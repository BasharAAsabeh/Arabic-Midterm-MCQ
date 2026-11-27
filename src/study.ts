import { chapters, questionById, questions, topicById } from './bank.ts';
import type { Question } from './bank.ts';

export const quickSizes = [10, 20, 30, 50] as const;
export const reviewModes = ['errors', 'saved', 'unanswered'] as const;
export type ReviewMode = typeof reviewModes[number];
export type Mode = ReviewMode | 'topic' | 'quick' | 'comprehensive' | 'retry';
export type BaseMode = Exclude<Mode, 'retry'>;
export type Order = 'original' | 'random';
export type QuickSize = typeof quickSizes[number];
export type Theme = 'light' | 'dark';
export type Grade = 'correct' | 'incorrect';
export type Response =
  | { kind: 'selected'; option: number }
  | { kind: 'graded'; option: number }
  | { kind: 'revealed' };

interface Item {
  id: string;
  options: number[];
}

export interface Session {
  key: string;
  mode: Mode;
  topicId?: string;
  items: Item[];
  responses: Partial<Record<string, Response>>;
  index: number;
  finished: boolean;
}

export interface Store {
  version: 1;
  settings: { theme: Theme; quickSize: QuickSize; topicOrder: Order; comprehensiveOrder: Order };
  grades: Partial<Record<string, Grade>>;
  saved: string[];
  sessions: Record<string, Session>;
  recent: string[];
  open: string | null;
}

export const modeLabels: Record<Mode, string> = {
  topic: 'اختبارات الموضوعات',
  quick: 'اختبار سريع',
  comprehensive: 'المراجعة الشاملة',
  errors: 'مراجعة الأخطاء',
  saved: 'الأسئلة المحفوظة',
  unanswered: 'الأسئلة غير المجاب عنها',
  retry: 'إعادة الأسئلة الخاطئة',
};

export function shuffled<T>(items: readonly T[], random = Math.random): T[] {
  const output = [...items];
  for (let i = output.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

export function quickSample(size: QuickSize, previous: readonly string[] = [], random = Math.random): Question[] {
  const selected = shuffled(chapters, random).map(chapter => chapter.questions[Math.floor(random() * chapter.questions.length)]);
  const initialIds = new Set(selected.map(question => question.id));
  const remaining = questions.filter(question => !initialIds.has(question.id));
  selected.push(...shuffled(remaining, random).slice(0, size - selected.length));

  const previousIds = new Set(previous);
  if (previousIds.size === selected.length && selected.every(question => previousIds.has(question.id))) {
    // The largest section always has an unused question even in the longest quick quiz.
    const chapter = chapters[0];
    const position = selected.findIndex(question => question.chapter === chapter.title);
    const alternatives = chapter.questions.filter(question => !previousIds.has(question.id));
    selected[position] = alternatives[Math.floor(random() * alternatives.length)];
  }

  return shuffled(selected, random);
}

export function sessionKey(mode: Mode, topicId?: string): string {
  return mode === 'topic' ? `topic:${topicId}` : mode;
}

export function createSession(
  mode: Mode, bank: readonly Question[], order: Order, topicId?: string, index = 0, random = Math.random,
): Session {
  return {
    key: sessionKey(mode, topicId),
    mode,
    topicId,
    items: (order === 'random' ? shuffled(bank, random) : bank).map(question => ({
      id: question.id,
      options: mode === 'quick' || order === 'random' ? shuffled([0, 1, 2, 3], random) : [0, 1, 2, 3],
    })),
    responses: {},
    index,
    finished: false,
  };
}

export function saveSession(store: Store, session: Session): Store {
  return {
    ...store,
    sessions: { ...store.sessions, [session.key]: session },
    recent: [session.key, ...store.recent.filter(key => key !== session.key)],
    open: session.key,
  };
}

export function chooseOption(session: Session, option: number): Session {
  const id = session.items[session.index].id;
  const current = session.responses[id];
  if (session.finished || (current && current.kind !== 'selected')) return session;
  return { ...session, responses: { ...session.responses, [id]: { kind: 'selected', option } } };
}

export function revealAnswer(session: Session): Session {
  const id = session.items[session.index].id;
  const current = session.responses[id];
  if (session.finished || (current && current.kind !== 'selected')) return session;
  return { ...session, responses: { ...session.responses, [id]: { kind: 'revealed' } } };
}

export function checkAnswer(store: Store, session: Session): Store {
  const id = session.items[session.index].id;
  const current = session.responses[id];
  if (session.finished || current?.kind !== 'selected') return store;
  const grade = current.option === questionById.get(id)!.correctIndex ? 'correct' : 'incorrect';
  return saveSession(
    { ...store, grades: { ...store.grades, [id]: grade } },
    { ...session, responses: { ...session.responses, [id]: { kind: 'graded', option: current.option } } },
  );
}

export function toggleSaved(store: Store, id: string): Store {
  return {
    ...store,
    saved: store.saved.includes(id) ? store.saved.filter(saved => saved !== id) : [...store.saved, id],
  };
}

export function reviewQuestions(mode: ReviewMode, store: Store) {
  if (mode === 'saved') {
    const saved = new Set(store.saved);
    return questions.filter(question => saved.has(question.id));
  }
  return questions.filter(question => mode === 'errors' ? store.grades[question.id] === 'incorrect' : !store.grades[question.id]);
}

function count() {
  return { correct: 0, incorrect: 0, left: 0, revealed: 0, total: 0 };
}

export function summarize(session: Session) {
  const total = count();
  const byTopic = new Map<string, ReturnType<typeof count>>();
  const wrong: Question[] = [];

  for (const { id } of session.items) {
    const question = questionById.get(id)!;
    const response = session.responses[id];
    let topic = byTopic.get(question.topicId);
    if (!topic) {
      topic = count();
      byTopic.set(question.topicId, topic);
    }

    let status: 'correct' | 'incorrect' | 'left' | 'revealed' = 'left';
    if (response?.kind === 'revealed') status = 'revealed';
    if (response?.kind === 'graded') {
      status = response.option === question.correctIndex ? 'correct' : 'incorrect';
      if (status === 'incorrect') wrong.push(question);
    }
    total[status]++;
    total.total++;
    topic[status]++;
    topic.total++;
  }
  return { ...total, byTopic, wrong, answered: total.correct + total.incorrect };
}

export function coverage(bank: readonly Question[], grades: Store['grades']) {
  let answered = 0;
  let correct = 0;
  for (const { id } of bank) {
    if (grades[id]) answered++;
    if (grades[id] === 'correct') correct++;
  }
  return { answered, correct };
}

export const percentage = (part: number, whole: number) => whole ? Math.round(100 * part / whole) : 0;

export const storageKey = 'midad-study-v1';

export function emptyStore(theme: Theme = 'light'): Store {
  return {
    version: 1,
    settings: { theme, quickSize: 20, topicOrder: 'original', comprehensiveOrder: 'original' },
    grades: {},
    saved: [],
    sessions: {},
    recent: [],
    open: null,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function indexIn(value: unknown, count: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < count;
}

function isQuestionId(value: unknown): value is string {
  return typeof value === 'string' && questionById.has(value);
}

function modeExists(value: unknown): value is Mode {
  return typeof value === 'string' && Object.hasOwn(modeLabels, value);
}

function readSession(key: string, value: unknown): Session | null {
  if (!record(value) || !modeExists(value.mode) || !Array.isArray(value.items) || !value.items.length) return null;
  const { mode, items, index, finished } = value;
  const topicId = typeof value.topicId === 'string' ? value.topicId : undefined;
  if (key !== sessionKey(mode, topicId) || !indexIn(index, items.length) || typeof finished !== 'boolean') return null;

  const ids = new Set<string>();
  const validatedItems: Item[] = [];
  for (const item of items) {
    if (!record(item) || !isQuestionId(item.id) || ids.has(item.id)) return null;
    const options = item.options;
    if (!Array.isArray(options) || options.length !== 4 || new Set(options).size !== 4 || !options.every(option => indexIn(option, 4))) return null;
    validatedItems.push({ id: item.id, options });
    ids.add(item.id);
  }

  if (mode === 'comprehensive' && ids.size !== questions.length) return null;
  if (mode === 'quick' && (
    !quickSizes.some(size => size === ids.size) ||
    !chapters.every(chapter => chapter.questions.some(question => ids.has(question.id)))
  )) return null;
  if (mode === 'topic') {
    const topic = topicId && topicById.get(topicId);
    if (!topic || ids.size !== topic.questions.length || !topic.questions.every(question => ids.has(question.id))) return null;
  }

  const responses: Session['responses'] = {};
  if (record(value.responses)) {
    for (const [id, response] of Object.entries(value.responses)) {
      if (!ids.has(id) || !record(response)) continue;
      if (response.kind === 'revealed') responses[id] = { kind: 'revealed' };
      if ((response.kind === 'selected' || response.kind === 'graded') && indexIn(response.option, 4)) {
        responses[id] = { kind: response.kind, option: response.option };
      }
    }
  }
  return { key, mode, topicId, items: validatedItems, responses, index, finished };
}

export function decodeStore(serialized: string | null, theme: Theme = 'light'): Store {
  const store = emptyStore(theme);
  try {
    const parsed: unknown = serialized && JSON.parse(serialized);
    if (!record(parsed) || parsed.version !== store.version) return store;
    const { settings, grades, saved, sessions, recent, open } = parsed;
    if (record(settings)) {
      if (settings.theme === 'light' || settings.theme === 'dark') store.settings.theme = settings.theme;
      const quickSize = quickSizes.find(size => size === settings.quickSize);
      if (quickSize) store.settings.quickSize = quickSize;
      if (settings.topicOrder === 'random') store.settings.topicOrder = 'random';
      if (settings.comprehensiveOrder === 'random') store.settings.comprehensiveOrder = 'random';
    }
    if (record(grades)) {
      for (const [id, grade] of Object.entries(grades)) {
        if (isQuestionId(id) && (grade === 'correct' || grade === 'incorrect')) store.grades[id] = grade;
      }
    }
    if (Array.isArray(saved)) store.saved = [...new Set(saved.filter(isQuestionId))];
    if (record(sessions)) {
      for (const [key, candidate] of Object.entries(sessions)) {
        const session = readSession(key, candidate);
        if (session) store.sessions[key] = session;
      }
    }
    const keys = Object.keys(store.sessions);
    const validRecent = Array.isArray(recent)
      ? recent.filter(key => typeof key === 'string' && Object.hasOwn(store.sessions, key))
      : [];
    store.recent = [...new Set([...validRecent, ...keys])];
    if (typeof open === 'string' && Object.hasOwn(store.sessions, open)) store.open = open;
    return store;
  } catch {
    return store;
  }
}
