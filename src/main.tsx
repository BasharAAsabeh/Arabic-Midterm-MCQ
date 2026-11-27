import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { number, pages, questionById, questions, topicById } from './bank.ts';
import { Home, reviewEmpty, reviewIcons } from './home.tsx';
import { Icon } from './icons.tsx';
import { Quiz, Results } from './quiz.tsx';
import {
  checkAnswer, chooseOption, createSession, decodeStore, emptyStore, modeLabels, quickSample,
  quickSizes, revealAnswer, reviewQuestions, saveSession, sessionKey, storageKey, summarize, toggleSaved,
} from './study.ts';
import type { Order, QuickSize, ReviewMode, Session, Store } from './study.ts';
import '@fontsource-variable/noto-sans-arabic';
import './style.css';

type View =
  | { screen: 'home'; catalog?: boolean }
  | { screen: 'setup'; mode: 'quick' | 'comprehensive' | 'topic'; topicId?: string }
  | { screen: 'review'; mode: ReviewMode }
  | { screen: 'session' };

function loadStore() {
  const theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try {
    return decodeStore(window.localStorage.getItem(storageKey), theme);
  } catch {
    return emptyStore(theme);
  }
}

function Setup({ view, store, onSettings, onStart, onResume }: {
  view: Extract<View, { screen: 'setup' }>;
  store: Store;
  onSettings: (settings: Partial<Store['settings']>) => void;
  onStart: (session: Session) => void;
  onResume: (session: Session) => void;
}) {
  const { mode, topicId } = view;
  const topic = topicId ? topicById.get(topicId) : undefined;
  const quick = mode === 'quick';
  const comprehensive = mode === 'comprehensive';
  const previous = store.sessions[sessionKey(mode, topicId)];
  const orderKey = comprehensive ? 'comprehensiveOrder' : 'topicOrder';
  const order = store.settings[orderKey];
  const quickSize = store.settings.quickSize;
  const choices = Object.entries({
    original: comprehensive ? 'حسب ترتيب الموضوعات' : 'الترتيب الأصلي',
    random: 'ترتيب عشوائي',
  }) as [Order, string][];

  function start() {
    const bank = quick ? quickSample(quickSize, previous?.items.map(item => item.id)) : topic?.questions ?? questions;
    onStart(createSession(mode, bank, quick ? 'original' : order, topicId));
  }

  return (
    <section className="setup panel study-page" aria-labelledby="setup-title">
      <span className={`icon-box ${quick ? 'amber' : comprehensive ? 'violet' : 'green'}`}><Icon name={quick ? 'bolt' : comprehensive ? 'book' : 'grid'} /></span>
      <p className="context-label">{topic?.chapter ?? 'أوضاع الدراسة'}</p>
      <h1 id="setup-title">{topic ? pages(topic.title) : modeLabels[mode]}</h1>
      <p className="setup-description">{quick ? 'اختر عدد الأسئلة. تشمل كل محاولة أسئلة من الأقسام الخمسة.'
        : comprehensive ? `تشمل المراجعة جميع أسئلة البنك وعددها ${number(questions.length)} سؤالًا.`
          : `يضم هذا الموضوع ${number(topic!.questions.length)} سؤالًا.`}</p>

      <fieldset className="setup-options">
        <legend>{quick ? 'عدد الأسئلة' : 'ترتيب الأسئلة'}</legend>
        <div className={`setup-choice-grid ${quick ? 'four' : ''}`}>
          {quick ? quickSizes.map(size => (
            <label className="setup-choice" key={size}>
              <input type="radio" name="size" checked={quickSize === size} onChange={() => onSettings({ quickSize: size })} />
              <span>{number(size)} {size === 10 ? 'أسئلة' : 'سؤالًا'}</span>
            </label>
          )) : choices.map(([value, label]) => (
            <label className="setup-choice" key={value}>
              <input type="radio" name="order" checked={order === value} onChange={() => onSettings({ [orderKey]: value })} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="setup-actions">
        {previous && !previous.finished && <button className="button primary" onClick={() => onResume(previous)}>استئناف المحاولة</button>}
        <button className={`button ${previous && !previous.finished ? 'secondary' : 'primary'}`} onClick={start}>
          {quick && previous ? 'اختبار سريع جديد' : previous ? 'بدء محاولة جديدة' : comprehensive ? 'بدء المراجعة' : 'بدء الاختبار'}
        </button>
      </div>
    </section>
  );
}

function ReviewList({ mode, store, onStart, onResume, onTopics }: {
  mode: ReviewMode;
  store: Store;
  onStart: (session: Session) => void;
  onResume: (session: Session) => void;
  onTopics: () => void;
}) {
  const bank = reviewQuestions(mode, store);
  const previous = store.sessions[mode];

  return (
    <section className="study-page review-page panel">
      <span className="icon-box green"><Icon name={reviewIcons[mode]} /></span>
      <h1>{modeLabels[mode]}</h1>
      <p>عدد الأسئلة {number(bank.length)}</p>
      {bank.length === 0 && <p className="empty-message">{reviewEmpty[mode]}</p>}
      <div className="setup-actions">
        {previous && !previous.finished && <button className="button secondary" onClick={() => onResume(previous)}>استئناف المحاولة</button>}
        {bank.length > 0 && <button className="button primary" onClick={() => onStart(createSession(mode, bank, 'original'))}>بدء المراجعة</button>}
        {bank.length === 0 && <button className="button secondary" onClick={onTopics}>العودة إلى الموضوعات</button>}
      </div>
      {!!bank.length && <ul className="question-list">
        {bank.map((question, index) => (
          <li key={question.id}>
            <button onClick={() => onStart(createSession(mode, bank, 'original', undefined, index))}>
              <span className="list-number">{number(index + 1)}</span>
              <span><small>{question.chapter} · {pages(question.topic)}</small><strong>{question.question}</strong></span>
            </button>
          </li>
        ))}
      </ul>}
    </section>
  );
}

function App() {
  const [store, setStore] = useState(loadStore);
  const [view, setView] = useState<View>(() => store.open ? { screen: 'session' } : { screen: 'home' });
  const [storageFailed, setStorageFailed] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const resetDialog = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const session = store.open ? store.sessions[store.open] : undefined;
  const sessionIndex = session?.index;
  const sessionKeyValue = session?.key;
  const finished = session?.finished;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = store.settings.theme;
  }, [store.settings.theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(store));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [store]);

  useEffect(() => {
    const heading = main.current?.querySelector('h1');
    document.title = heading ? `${heading.textContent} | مِداد` : 'مِداد | مراجعة اللغة العربية';
    if (view.screen === 'home' && view.catalog) {
      const catalog = document.getElementById('topics');
      catalog?.focus({ preventScroll: true });
      catalog?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
      if (view.screen !== 'home') main.current?.focus({ preventScroll: true });
    }
  }, [view, sessionIndex, sessionKeyValue, finished]);

  useEffect(() => {
    if (showReset) resetDialog.current?.showModal();
    else resetDialog.current?.close();
  }, [showReset]);

  function open(view: View) {
    setStore(current => ({ ...current, open: null }));
    if (window.location.hash === '#topics') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setView(view);
  }

  function start(newSession: Session) {
    setStore(current => saveSession(current, newSession));
    setView({ screen: 'session' });
  }

  function continueStudy() {
    const unfinished = store.recent.map(key => store.sessions[key]).find(item => !item.finished);
    if (unfinished) start(unfinished);
    else open({ screen: 'setup', mode: 'comprehensive' });
  }

  function changeSession(update: (session: Session) => Session) {
    setStore(current => {
      if (!current.open) return current;
      const active = current.sessions[current.open];
      const updated = update(active);
      return updated === active ? current : saveSession(current, updated);
    });
  }

  function check() {
    setStore(current => current.open ? checkAnswer(current, current.sessions[current.open]) : current);
  }

  function saveQuestion() {
    setStore(current => {
      if (!current.open) return current;
      const active = current.sessions[current.open];
      return toggleSaved(current, active.items[active.index].id);
    });
  }

  function newQuick() {
    if (!session) return;
    const size = quickSizes.find(value => value === session.items.length) ?? store.settings.quickSize;
    start(createSession('quick', quickSample(size, session.items.map(item => item.id)), 'original'));
  }

  function retry() {
    if (!session) return;
    const bank = session.items.map(item => questionById.get(item.id)!);
    start(createSession(session.mode, bank, session.mode === 'quick' ? 'random' : 'original', session.topicId));
  }

  function retryWrong() {
    if (!session) return;
    start(createSession('retry', summarize(session).wrong, 'original'));
  }

  function setSettings(settings: Partial<Store['settings']>) {
    setStore(current => ({ ...current, settings: { ...current.settings, ...settings } }));
  }

  function reset() {
    setStore(current => ({ ...emptyStore(current.settings.theme), settings: current.settings }));
    setShowReset(false);
    open({ screen: 'home' });
  }

  const dark = store.settings.theme === 'dark';
  const onTopics = () => open({ screen: 'home', catalog: true });

  return (
    <>
      <a className="skip-link" href="#main">انتقل إلى المحتوى</a>
      <header className="site-header">
        <div className="site-header-inner frame">
          <button className="brand" onClick={() => open({ screen: 'home' })} aria-label="مِداد، الصفحة الرئيسية">
            <span className="brand-icon"><Icon name="book" size={25} /></span>
            <span><strong>مِداد</strong><small>مراجعة اللغة العربية</small></span>
          </button>
          <div className="header-actions">
            {view.screen !== 'home' && <button className="button secondary home-button" onClick={() => open({ screen: 'home' })}><Icon name="home" size={18} />الرئيسية</button>}
            <button className="button secondary theme-button" onClick={() => setSettings({ theme: dark ? 'light' : 'dark' })}>
              <Icon name={dark ? 'sun' : 'moon'} size={18} />{dark ? 'الوضع الفاتح' : 'الوضع الداكن'}
            </button>
          </div>
        </div>
      </header>

      <main className="frame site-main" id="main" tabIndex={-1} ref={main}>
        {storageFailed && <p className="storage-warning" role="status"><Icon name="info" size={20} /> تعذّر حفظ التقدّم على هذا الجهاز. يمكنك مواصلة الدراسة في الصفحة الحالية.</p>}
        {view.screen === 'home' && <Home store={store} onContinue={continueStudy}
          onQuick={() => open({ screen: 'setup', mode: 'quick' })}
          onComprehensive={() => open({ screen: 'setup', mode: 'comprehensive' })}
          onReview={mode => open({ screen: 'review', mode })}
          onTopic={topicId => open({ screen: 'setup', mode: 'topic', topicId })} />}
        {view.screen === 'setup' && <Setup view={view} store={store} onSettings={setSettings} onStart={start} onResume={start} />}
        {view.screen === 'review' && <ReviewList mode={view.mode} store={store} onStart={start} onResume={start} onTopics={onTopics} />}
        {view.screen === 'session' && session && (session.finished
          ? <Results session={session} onRetryWrong={retryWrong} onRetry={retry} onTopics={onTopics} onNewQuick={newQuick} />
          : <Quiz key={session.key} session={session} saved={store.saved.includes(session.items[session.index].id)}
            onChoose={option => changeSession(active => chooseOption(active, option))}
            onCheck={check}
            onReveal={() => changeSession(revealAnswer)}
            onSave={saveQuestion}
            onNavigate={index => changeSession(active => ({ ...active, index }))}
            onFinish={() => changeSession(active => ({ ...active, finished: true }))}
            onNewQuick={newQuick} />)}
      </main>

      <footer className="site-footer">
        <div className="frame footer-inner">
          <span><Icon name="book" size={18} /> مِداد · اللغة العربية ({number(1)})</span>
          <button className="button quiet" onClick={() => setShowReset(true)}>تصفير التقدّم</button>
        </div>
      </footer>

      <dialog className="reset-dialog panel" ref={resetDialog} aria-labelledby="reset-title" onClose={() => setShowReset(false)}>
        <h2 id="reset-title">هل تريد تصفير التقدّم؟</h2>
        <p>سيُحذف سجل الإجابات والاختبارات الجارية والأسئلة المحفوظة من هذا الجهاز. سيبقى بنك الأسئلة كاملًا.</p>
        <div className="setup-actions">
          <button className="button secondary" autoFocus onClick={() => setShowReset(false)}>إلغاء</button>
          <button className="button danger" onClick={reset}>تأكيد تصفير التقدّم</button>
        </div>
      </dialog>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
