import { chapters, number, pages, questions, topics } from './bank.ts';
import { Icon } from './icons.tsx';
import { coverage, modeLabels, percentage, reviewModes, reviewQuestions } from './study.ts';
import type { ReviewMode, Store } from './study.ts';

export const reviewIcons: Record<ReviewMode, string> = { errors: 'undo', saved: 'bookmark', unanswered: 'list' };

export const reviewEmpty: Record<ReviewMode, string> = {
  errors: 'تظهر هنا الأسئلة التي كانت آخر إجابة عنها غير صحيحة.',
  saved: 'استخدم زر «حفظ للمراجعة» أثناء الدراسة لإضافة سؤال إلى هذه القائمة.',
  unanswered: 'لقد تحققت من إجابتك عن جميع أسئلة البنك.',
};

const chapterIcons = ['book', 'pen', 'quote', 'layers', 'mountain'];

export function Home({ store, onContinue, onQuick, onComprehensive, onReview, onTopic }: {
  store: Store;
  onContinue: () => void;
  onQuick: () => void;
  onComprehensive: () => void;
  onReview: (mode: ReviewMode) => void;
  onTopic: (id: string) => void;
}) {
  const overview = coverage(questions, store.grades);
  const completed = percentage(overview.answered, questions.length);
  const hasSession = store.recent.some(key => !store.sessions[key].finished);

  return (
    <div className="home-page">
      <section className="hero panel">
        <div className="hero-copy">
          <p className="hero-kicker"><span /> امتحان منتصف الفصل · اللغة العربية ({number(1)})</p>
          <h1>مراجعة اللغة العربية</h1>
          <p>تدرّب على أسئلة المنهج، وراجع إجاباتك<br className="hero-break" /> وشروحها بالسرعة التي تناسبك.</p>
          <div className="hero-actions">
            <button className="button hero-primary" onClick={onContinue}><Icon name="playlist" size={19} />متابعة الدراسة</button>
            <span>{hasSession ? 'تابع من حيث توقفت' : 'يُحفظ تقدّمك على هذا الجهاز'}</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="seal">
            <span className="seal-diamond north" />
            <span className="seal-diamond west" />
            <span className="seal-diamond east" />
            <span className="seal-diamond south" />
            <span className="seal-letter">ض</span>
          </div>
        </div>
      </section>

      <section className="overview-grid" aria-label="ملخص التقدّم">
        <div className="overview-card panel">
          <span className="icon-box green"><Icon name="layers" /></span>
          <div><p>بنك الأسئلة</p><strong>{number(questions.length)}</strong><small>{number(topics.length)} موضوعًا</small></div>
        </div>
        <div className="overview-card panel">
          <span className="icon-box amber"><Icon name="circle" /></span>
          <div><p>الأسئلة المنجزة</p><strong>{number(overview.answered)}</strong><small>{number(completed)}٪ من البنك</small></div>
        </div>
        <div className="overview-card panel">
          <span className="icon-box violet"><Icon name="target" /></span>
          <div><p>نسبة الإجابات الصحيحة</p><strong>{overview.answered ? `${number(percentage(overview.correct, overview.answered))}٪` : '—'}</strong><small>من الأسئلة المجاب عنها</small></div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="modes-heading">
        <div className="section-heading"><h2 id="modes-heading">أوضاع الدراسة</h2></div>
        <div className="mode-grid">
          <a className="mode-card panel" href="#topics">
            <span className="icon-box green"><Icon name="grid" /></span>
            <span className="mode-copy"><strong>اختبارات الموضوعات</strong><small>تدرّب على جميع أسئلة موضوع تختاره.</small></span>
          </a>
          <button className="mode-card panel" onClick={onQuick}>
            <span className="icon-box amber"><Icon name="bolt" /></span>
            <span className="mode-copy"><strong>اختبار سريع</strong><small>أسئلة عشوائية من الأقسام الخمسة.</small></span>
          </button>
          <button className="mode-card panel" onClick={onComprehensive}>
            <span className="icon-box violet"><Icon name="book" /></span>
            <span className="mode-copy"><strong>المراجعة الشاملة</strong><small>راجع الأسئلة الـ{number(questions.length)} مع حفظ تقدّمك.</small></span>
          </button>
        </div>
        <div className="review-grid">
          {reviewModes.map(mode => (
            <button className="review-link" key={mode} onClick={() => onReview(mode)}>
              <Icon name={reviewIcons[mode]} size={19} /><span>{modeLabels[mode]}</span>
              <span className="review-count">{number(reviewQuestions(mode, store).length)}</span>
            </button>
          ))}
        </div>
      </section>

      <section id="topics" tabIndex={-1} className="home-section catalog" aria-labelledby="topics-heading">
        <div className="section-heading"><h2 id="topics-heading">موضوعات المراجعة</h2><p>{number(chapters.length)} أقسام تشمل {number(topics.length)} موضوعًا.</p></div>
        {chapters.map((chapter, index) => {
          const progress = coverage(chapter.questions, store.grades);
          return (
            <section className={`chapter chapter-${index}`} key={chapter.title}>
              <div className="chapter-heading">
                <span className="icon-box"><Icon name={chapterIcons[index]} /></span>
                <div><h3>{chapter.title}</h3><p>الموضوعات {number(chapter.topics.length)} · الأسئلة {number(chapter.questions.length)}</p></div>
                <span className="chapter-progress">{number(progress.answered)} منجز · {progress.answered ? `${number(percentage(progress.correct, progress.answered))}٪ صحيح` : '— صحيح'}</span>
              </div>
              <div className="topic-grid">
                {chapter.topics.map(topic => {
                  const stats = coverage(topic.questions, store.grades);
                  return (
                    <button className="topic-card panel" key={topic.id} onClick={() => onTopic(topic.id)}>
                      <span className="topic-title">{pages(topic.title)}</span>
                      <span className="topic-count">{number(topic.questions.length)} {topic.questions.length < 11 ? 'أسئلة' : 'سؤالًا'}</span>
                      <progress aria-hidden="true" value={stats.answered} max={topic.questions.length} />
                      <span className="topic-details">
                        <span>{number(stats.answered)} منجز</span>
                        <span>{stats.answered ? `${number(percentage(stats.correct, stats.answered))}٪ صحيح` : '— صحيح'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </section>
    </div>
  );
}
