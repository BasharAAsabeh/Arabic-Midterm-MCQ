import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { number, pages, parsePosition, questionById, topicById } from './bank.ts';
import { Icon } from './icons.tsx';
import { modeLabels, percentage, summarize } from './study.ts';
import type { Session } from './study.ts';

const letters = ['أ', 'ب', 'ج', 'د'];

function JumpControls({ session, onJump }: { session: Session; onJump: (index: number) => void }) {
  const [destination, setDestination] = useState('');
  const [destinationTopic, setDestinationTopic] = useState('');
  const [error, setError] = useState(false);
  const id = useId();
  const topicStarts = new Map<string, number>();
  for (const [index, item] of session.items.entries()) {
    const topicId = questionById.get(item.id)!.topicId;
    if (!topicStarts.has(topicId)) topicStarts.set(topicId, index);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const target = parsePosition(destination);
    if (!(target >= 1 && target <= session.items.length)) {
      setError(true);
      return;
    }
    setError(false);
    setDestination('');
    onJump(target - 1);
  }

  return (
    <div className="jump-controls">
      <form className="jump-form" onSubmit={submit} noValidate>
        <label htmlFor={id}>الانتقال إلى رقم السؤال</label>
        <div className="jump-input">
          <input id={id} type="text" inputMode="numeric" autoComplete="off" placeholder={number(session.index + 1)}
            value={destination} onChange={event => { setDestination(event.target.value); setError(false); }}
            aria-invalid={error} aria-describedby={error ? `${id}-error` : undefined} />
          <button className="button secondary" type="submit">انتقال</button>
        </div>
        {error && <p className="field-error" id={`${id}-error`} role="alert">أدخل رقمًا من {number(1)} إلى {number(session.items.length)}.</p>}
      </form>
      {topicStarts.size > 1 && <div className="jump-topic">
        <label htmlFor={`${id}-topic`}>الانتقال إلى الموضوع</label>
        <div className="jump-input">
          <select id={`${id}-topic`} value={destinationTopic} onChange={event => setDestinationTopic(event.target.value)}>
            <option value="">اختر موضوعًا</option>
            {[...topicStarts.keys()].map(topicId => {
              const item = topicById.get(topicId)!;
              return <option key={topicId} value={topicId}>{item.chapter} · {pages(item.title)}</option>;
            })}
          </select>
          <button className="button secondary" disabled={!destinationTopic} aria-label="اذهب إلى الموضوع" onClick={() => {
            onJump(topicStarts.get(destinationTopic)!);
            setDestinationTopic('');
          }}>انتقال</button>
        </div>
      </div>}
    </div>
  );
}

export function Quiz({ session, saved, onChoose, onCheck, onReveal, onSave, onNavigate, onFinish, onNewQuick }: {
  session: Session;
  saved: boolean;
  onChoose: (option: number) => void;
  onCheck: () => void;
  onReveal: () => void;
  onSave: () => void;
  onNavigate: (index: number) => void;
  onFinish: () => void;
  onNewQuick: () => void;
}) {
  const { index, items } = session;
  const item = items[index];
  const question = questionById.get(item.id)!;
  const response = session.responses[item.id];
  const selected = response && 'option' in response ? response.option : undefined;
  const locked = response?.kind === 'graded' || response?.kind === 'revealed';
  const grade = response?.kind === 'graded' ? (selected === question.correctIndex ? 'correct' : 'incorrect') : undefined;
  const stats = summarize(session);
  const last = index === items.length - 1;

  function advance() {
    if (last) onFinish();
    else onNavigate(index + 1);
  }

  return (
    <div className="study-page">
      <section className="quiz-progress panel" aria-label="تقدّم الاختبار">
        <div className="quiz-progress-heading">
          <div><p className="context-label">{modeLabels[session.mode]}</p><h1>السؤال {number(index + 1)} من {number(items.length)}</h1></div>
          {session.mode === 'quick' && <button className="button secondary" onClick={onNewQuick}>اختبار سريع جديد</button>}
        </div>
        <progress value={stats.answered} max={items.length} aria-label="الأسئلة المجاب عنها" />
        <div className="progress-details" aria-live="polite">
          <span>أُجيب عن {number(stats.answered)} من {number(items.length)}</span>
          <span><Icon name="eye" size={18} /> كُشفت الإجابة عن {number(stats.revealed)} دون محاولة</span>
        </div>
        {session.mode === 'comprehensive' && <JumpControls session={session} onJump={onNavigate} />}
      </section>

      <section className="question-panel panel" aria-labelledby="question-title">
        <div className="question-top">
          <div className="question-topic">{question.chapter}<span aria-hidden="true">·</span>{pages(question.topic)}</div>
          <button className="button secondary save-button" aria-pressed={saved} aria-label="حفظ للمراجعة" onClick={onSave}>
            <Icon name="bookmark" size={19} />{saved ? 'محفوظ للمراجعة' : 'حفظ للمراجعة'}
          </button>
        </div>
        <h2 id="question-title" tabIndex={-1}>{question.question}</h2>

        <form onSubmit={event => { event.preventDefault(); onCheck(); }}>
          <fieldset className="options" disabled={locked}>
            <legend className="sr-only">اختر إجابة واحدة</legend>
            {item.options.map((option, position) => {
              const isCorrect = locked && option === question.correctIndex;
              const isWrong = grade === 'incorrect' && selected === option;
              return (
                <label className={`option ${isCorrect ? 'option-correct' : isWrong ? 'option-wrong' : ''}`} key={option}>
                  <input type="radio" name="answer" checked={selected === option} onChange={() => onChoose(option)} />
                  <span className="option-letter">{letters[position]}</span><span className="option-text">{question.options[option]}</span>
                  {isCorrect && <span className="option-marker">الإجابة الصحيحة</span>}
                  {isWrong && <span className="option-marker">اختيارك</span>}
                </label>
              );
            })}
          </fieldset>
          <div className="question-actions">
            <button className="button primary" type="submit" disabled={selected === undefined || locked}><Icon name="check" size={19} />تحقق من الإجابة</button>
            <button className="button secondary" type="button" onClick={onReveal}><Icon name="eye" size={19} />إظهار الإجابة</button>
          </div>
        </form>

        <div aria-live="polite">
          {locked && <div className={`feedback ${grade ?? 'revealed'}`}>
            <p className="feedback-title">{grade === 'correct' ? 'إجابة صحيحة' : grade === 'incorrect' ? 'إجابة غير صحيحة' : 'كُشفت الإجابة دون محاولة'}</p>
            <p><strong>الإجابة الصحيحة</strong> {question.options[question.correctIndex]}</p>
            <p><strong>الشرح</strong> {question.explanation}</p>
            <p className="source"><Icon name="book" size={16} /> صفحات المصدر {pages(question.sourcePages)}</p>
          </div>}
        </div>
      </section>

      <nav className="quiz-navigation" aria-label="التنقل بين الأسئلة">
        <div>
          <button className="button secondary" disabled={index === 0} onClick={() => onNavigate(index - 1)}>السابق</button>
          <button className="button primary" disabled={last} onClick={() => onNavigate(index + 1)}>التالي</button>
          <button className="button quiet" onClick={advance}>تجاوز السؤال</button>
        </div>
        <button className="button secondary" onClick={onFinish}>إنهاء الاختبار</button>
      </nav>
    </div>
  );
}

export function Results({ session, onRetryWrong, onRetry, onTopics, onNewQuick }: {
  session: Session;
  onRetryWrong: () => void;
  onRetry: () => void;
  onTopics: () => void;
  onNewQuick: () => void;
}) {
  const stats = summarize(session);
  return (
    <div className="study-page results-page">
      <section className="results-hero panel">
        <span className="icon-box green"><Icon name="target" size={26} /></span>
        <p className="context-label">{modeLabels[session.mode]}</p>
        <h1>نتائج الاختبار</h1>
        <p>أُجيب عن {number(stats.answered)} من {number(stats.total)}.</p>
        <dl className="score-grid">
          <div><dt>إجابات صحيحة</dt><dd>{number(stats.correct)}</dd></div>
          <div><dt>إجابات غير صحيحة</dt><dd>{number(stats.incorrect)}</dd></div>
          <div><dt>أسئلة متروكة</dt><dd>{number(stats.left)}</dd></div>
          <div><dt>مكشوفة دون محاولة</dt><dd>{number(stats.revealed)}</dd></div>
        </dl>
        <dl className="score-rates">
          <div><dt>نسبة الصحيح من مجموع الأسئلة</dt><dd>{number(percentage(stats.correct, stats.total))}٪</dd></div>
          <div><dt>نسبة الصحيح من المحاولات</dt><dd>{stats.answered ? `${number(percentage(stats.correct, stats.answered))}٪` : 'لا توجد محاولات'}</dd></div>
        </dl>
      </section>

      <section className="results-topics panel">
        <h2>النتائج حسب الموضوع</h2>
        {[...stats.byTopic].map(([id, result]) => {
          const topic = topicById.get(id)!;
          return (
            <article className="result-topic" key={id}>
              <div><p>{topic.chapter}</p><h3>{pages(topic.title)}</h3></div>
              <p>{number(result.correct)} صحيح · {number(result.incorrect)} خطأ · {number(result.left)} متروك · {number(result.revealed)} مكشوف</p>
            </article>
          );
        })}
      </section>
      <div className="results-actions">
        <button className="button primary" onClick={onRetryWrong} disabled={stats.incorrect === 0}>إعادة الأسئلة الخاطئة</button>
        <button className="button secondary" onClick={onRetry}>إعادة الاختبار</button>
        {session.mode === 'quick' && <button className="button secondary" onClick={onNewQuick}>اختبار سريع جديد</button>}
        <button className="button secondary" onClick={onTopics}>العودة إلى الموضوعات</button>
      </div>
    </div>
  );
}
