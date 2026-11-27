import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseBank } from '../scripts/import-questions.mjs';
import { chapters, number, parsePosition, questionById, questions, topics } from '../src/bank.ts';
import {
  checkAnswer, chooseOption, coverage, createSession, decodeStore, emptyStore,
  quickSample, quickSizes, revealAnswer, reviewQuestions, saveSession, summarize, toggleSaved,
} from '../src/study.ts';

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test('the import preserves every source record and the complete coverage map', async () => {
  const source = await readFile(new URL('../Arabic_Midterm_MCQ_Bank_and_Codex_Prompt.md', import.meta.url), 'utf8');
  assert.deepEqual(questions, parseBank(source));
  assert.equal(questions.length, 480);
  assert.equal(questionById.size, 480);
  assert.deepEqual(chapters.map(chapter => chapter.questions.length), [220, 119, 75, 29, 37]);
  assert.deepEqual(topics.map(topic => topic.questions.length), [20, 29, 21, 16, 56, 32, 46, 23, 21, 23, 31, 7, 22, 15, 5, 24, 52, 18, 19]);

  for (const [index, question] of questions.entries()) {
    assert.equal(question.id, `Q${String(index + 1).padStart(3, '0')}`);
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(Number.isInteger(question.correctIndex) && question.correctIndex >= 0 && question.correctIndex < 4);
    assert.match(question.sourcePages, /^\d/);
    for (const text of [question.chapter, question.topic, question.question, question.explanation, ...question.options]) {
      assert.ok(text.trim());
      assert.doesNotMatch(text, /\p{Script=Latin}/u);
    }
  }
});

test('comprehensive and every topic session include their exact question IDs in both orders', () => {
  for (const [mode, topicId, bank] of [
    ['comprehensive', undefined, questions],
    ...topics.map(topic => ['topic', topic.id, topic.questions]),
  ]) {
    const ordered = createSession(mode, bank, 'original', topicId);
    const mixed = createSession(mode, bank, 'random', topicId, 0, seeded(1));
    const ids = bank.map(question => question.id);
    assert.deepEqual(ordered.items.map(item => item.id), ids);
    assert.deepEqual(new Set(mixed.items.map(item => item.id)), new Set(ids));
    assert.equal(mixed.items.length, ids.length);
    assert.notDeepEqual(mixed.items.map(item => item.id), ids);
    assert.ok(mixed.items.every(item => new Set(item.options).size === 4));
  }
});

test('quick samples of all sizes are unique, balanced, fresh, and successfully graded after shuffling', () => {
  for (const size of quickSizes) {
    for (let seed = 1; seed <= 24; seed++) {
      const bank = quickSample(size, [], seeded(seed));
      const ids = bank.map(question => question.id);
      assert.equal(new Set(ids).size, size);
      assert.equal(new Set(bank.map(question => question.chapter)).size, 5);
      const fresh = quickSample(size, ids, seeded(seed));
      assert.notDeepEqual(new Set(fresh.map(question => question.id)), new Set(ids));
      assert.equal(new Set(fresh.map(question => question.chapter)).size, 5);

      let session = createSession('quick', bank, 'original', undefined, 0, seeded(seed));
      assert.ok(session.items.some(item => item.options.join('') !== '0123'));
      let store = saveSession(emptyStore(), session);
      for (const [index, item] of session.items.entries()) {
        const question = questionById.get(item.id);
        const correctOption = item.options.find(index => question.options[index] === question.options[question.correctIndex]);
        assert.equal(correctOption, question.correctIndex);
        session = chooseOption({ ...session, index }, correctOption);
        store = checkAnswer(store, session);
        session = store.sessions.quick;
      }
      assert.equal(summarize(session).correct, size);
    }
  }
});

test('a reveal before checking is separate from a first verified correct or incorrect answer', () => {
  const bank = topics[0].questions;
  let session = createSession('topic', bank, 'original', topics[0].id);
  let store = saveSession(emptyStore(), session);
  session = revealAnswer(session);
  assert.equal(chooseOption(session, bank[0].correctIndex), session);
  assert.equal(checkAnswer(store, session), store);
  session = revealAnswer(chooseOption({ ...session, index: 1 }, bank[1].correctIndex));
  assert.equal(checkAnswer(store, session), store);
  store = checkAnswer(store, chooseOption({ ...session, index: 2 }, (bank[2].correctIndex + 1) % 4));
  session = store.sessions[session.key];
  assert.equal(chooseOption(session, bank[2].correctIndex), session);
  assert.equal(revealAnswer(session), session);
  store = checkAnswer(store, chooseOption({ ...session, index: 3 }, bank[3].correctIndex));
  session = store.sessions[session.key];
  store = toggleSaved(store, bank[0].id);

  assert.deepEqual(coverage(bank, store.grades), { answered: 2, correct: 1 });
  assert.deepEqual(reviewQuestions('errors', store).map(question => question.id), [bank[2].id]);
  assert.deepEqual(reviewQuestions('saved', store).map(question => question.id), [bank[0].id]);
  assert.ok(reviewQuestions('unanswered', store).some(question => question.id === bank[1].id));
  assert.ok(!reviewQuestions('unanswered', store).some(question => question.id === bank[3].id));
  const { correct, incorrect, left, revealed, answered } = summarize(session);
  assert.deepEqual({ correct, incorrect, left, revealed, answered }, { correct: 1, incorrect: 1, left: 16, revealed: 2, answered: 2 });
  const retry = createSession('retry', summarize(session).wrong, 'original');
  store = checkAnswer(store, chooseOption(retry, bank[2].correctIndex));
  assert.equal(reviewQuestions('errors', store).length, 0);
  assert.equal(reviewQuestions('saved', toggleSaved(store, bank[0].id)).length, 0);
});

test('the storage version preserves sessions, preferences and drafts while safely rejecting corruption', () => {
  const topic = topics[0];
  const stored = { ...emptyStore('dark'), saved: [topic.questions[0].id] };
  const first = createSession('topic', topic.questions, 'random', topic.id, 7, seeded(3));
  const last = chooseOption(createSession('comprehensive', questions, 'random', undefined, 417, seeded(4)), 3);
  const store = saveSession(saveSession(stored, first), last);
  assert.deepEqual(decodeStore(JSON.stringify(store)), store);
  assert.deepEqual(decodeStore('{bad json'), emptyStore());
  assert.deepEqual(decodeStore('{"version":2}'), emptyStore());
  const malformed = JSON.parse(JSON.stringify(store));
  malformed.sessions.comprehensive.items.pop();
  malformed.saved.push('bad-id');
  malformed.grades['bad-id'] = 'correct';
  const restored = decodeStore(JSON.stringify(malformed));
  assert.deepEqual(restored.sessions, { [first.key]: first });
  assert.deepEqual(restored.recent, [first.key]);
  assert.deepEqual(restored.saved, stored.saved);
  assert.equal(restored.open, null);
  assert.equal(restored.settings.theme, 'dark');
});

test('Arabic position input accepts Arabic, Persian, and Western digits', () => {
  assert.equal(number(480), '٤٨٠');
  for (const entered of ['480', '٤٨٠', '۴۸۰', ' ٤۸0 ']) assert.equal(parsePosition(entered), 480);
  for (const entered of ['', '٤.٥', '-٣', 'أربعة']) assert.ok(Number.isNaN(parsePosition(entered)));
});
