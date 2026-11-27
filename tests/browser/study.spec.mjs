import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const bank = JSON.parse(readFileSync(new URL('../../src/data/questions.json', import.meta.url), 'utf8'));
const byId = new Map(bank.map(question => [question.id, question]));
const topics = [...new Set(bank.map(question => question.topicId))];
const digits = new Intl.NumberFormat('ar-u-nu-arab', { useGrouping: false });
const ar = value => digits.format(value);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const option = (page, position) => page.locator('.option').nth(position);
const answer = page => page.locator('#question-title');
const data = page => page.evaluate(() => JSON.parse(localStorage.getItem('midad-study-v1')));
const active = async page => {
  const store = await data(page);
  return store.sessions[store.open];
};

async function enter(page, name) {
  await page.getByRole('button', { name: new RegExp('^' + name) }).click();
}

async function jump(page, value) {
  await page.getByLabel('الانتقال إلى رقم السؤال').fill(value);
  await page.getByLabel('الانتقال إلى رقم السؤال').press('Enter');
}

async function chooseCorrect(page) {
  const session = await active(page);
  const item = session.items[session.index];
  const question = byId.get(item.id);
  const displayedIndex = item.options.indexOf(question.correctIndex);
  await expect(page.locator('.option-text').nth(displayedIndex)).toHaveText(question.options[question.correctIndex]);
  await option(page, displayedIndex).click();
  await button(page, 'تحقق من الإجابة').click();
  await expect(page.locator('.feedback-title')).toHaveText('إجابة صحيحة');
}

test('all 19 topic quizzes open with complete membership and preserve their chosen order', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await expect(page.locator('.chapter')).toHaveCount(5);
  await expect(page.locator('.topic-card')).toHaveCount(19);
  await page.getByRole('link', { name: /^اختبارات الموضوعات/ }).click();
  await expect(heading(page, 'موضوعات المراجعة')).toBeInViewport();
  const original = bank.filter(item => item.topicId === topics[0]);

  for (const [index, topicId] of topics.entries()) {
    const topicBank = bank.filter(question => question.topicId === topicId);
    const title = topicBank[0].topic.replace(/[0-9]+/g, number => ar(Number(number)));
    await page.locator('.topic-card').filter({ has: page.getByText(title, { exact: true }) }).click();
    await expect(heading(page, title)).toBeVisible();
    await page.getByRole('radio', { name: index === 0 ? 'الترتيب الأصلي' : 'ترتيب عشوائي' }).check();
    await button(page, 'بدء الاختبار').click();
    await expect(heading(page, `السؤال ١ من ${ar(topicBank.length)}`)).toBeVisible();
    const session = await active(page);
    expect(session.mode).toBe('topic');
    expect(session.topicId).toBe(topicId);
    expect(new Set(session.items.map(item => item.id))).toEqual(new Set(topicBank.map(row => row.id)));
    if (index === 0) {
      expect(session.items.map(item => item.id)).toEqual(original.map(row => row.id));
      await expect(answer(page)).toHaveText(original[0].question);
      await button(page, 'التالي').click();
    } else if (topicBank.length >= 15) {
      expect(session.items.map(item => item.id)).not.toEqual(topicBank.map(row => row.id));
    }
    await button(page, 'الرئيسية').click();
  }
  await page.locator('.topic-card').filter({ hasText: original[0].topic }).click();
  await expect(page.getByRole('radio', { name: 'ترتيب عشوائي' })).toBeChecked();
  await button(page, 'استئناف المحاولة').click();
  await expect(answer(page)).toHaveText(original[1].question);
});

test('quick quizzes support all sizes, preserve a draft after reload, and generate a fresh balanced sample', async ({ page }) => {
  await page.goto('/');
  for (const [index, size] of [20, 10, 30, 50].entries()) {
    await enter(page, 'اختبار سريع');
    if (index === 0) await expect(page.getByRole('radio', { name: '٢٠ سؤالًا' })).toBeChecked();
    await page.getByRole('radio', { name: size === 10 ? '١٠ أسئلة' : `${ar(size)} سؤالًا`, exact: true }).check();
    await button(page, index === 0 ? 'بدء الاختبار' : 'اختبار سريع جديد').click();
    await expect(heading(page, `السؤال ١ من ${ar(size)}`)).toBeVisible();
    const session = await active(page);
    const ids = session.items.map(item => item.id);
    expect(new Set(ids).size).toBe(size);
    expect(new Set(ids.map(id => byId.get(id).chapter)).size).toBe(5);
    if (index === 0) {
      await chooseCorrect(page);
      await button(page, 'التالي').click();
      await option(page, 2).click();
      const before = await active(page);
      const question = await answer(page).textContent();
      const options = await page.locator('.option-text').allTextContents();
      await page.reload();
      await expect(answer(page)).toHaveText(question);
      expect(await page.locator('.option-text').allTextContents()).toEqual(options);
      await expect(page.getByRole('radio').nth(2)).toBeChecked();
      await expect(page.getByText('أُجيب عن ١ من ٢٠')).toBeVisible();
      expect(await active(page)).toEqual(before);
      await button(page, 'الرئيسية').click();
      await button(page, 'متابعة الدراسة').click();
      await expect(answer(page)).toHaveText(question);
      await button(page, 'اختبار سريع جديد').click();
      await expect(heading(page, 'السؤال ١ من ٢٠')).toBeVisible();
      const fresh = await active(page);
      expect(new Set(fresh.items.map(item => item.id))).not.toEqual(new Set(ids));
      expect(new Set(fresh.items.map(item => byId.get(item.id).chapter)).size).toBe(5);
      expect(fresh.responses).toEqual({});
    }
    await button(page, 'الرئيسية').click();
  }
});

test('comprehensive review renders all 480 original questions and can jump, shuffle, and resume', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await enter(page, 'المراجعة الشاملة');
  await expect(page.getByRole('radio', { name: 'حسب ترتيب الموضوعات' })).toBeChecked();
  await button(page, 'بدء المراجعة').click();
  await expect(heading(page, 'السؤال ١ من ٤٨٠')).toBeVisible();
  await jump(page, '٤٨١');
  await expect(page.getByRole('alert')).toHaveText('أدخل رقمًا من ١ إلى ٤٨٠.');
  await jump(page, '۴۸۰');
  await expect(answer(page)).toHaveText(bank.at(-1).question);
  await page.getByLabel('الانتقال إلى الموضوع').selectOption('imperative');
  await button(page, 'اذهب إلى الموضوع').click();
  await expect(answer(page)).toHaveText(bank.find(question => question.topicId === 'imperative').question);
  await jump(page, '١');
  await expect(answer(page)).toHaveText(bank[0].question);

  const displayed = await page.evaluate(async size => {
    const questions = [];
    const next = [...document.querySelectorAll('.quiz-navigation button')].find(button => button.textContent === 'التالي');
    for (let i = 0; i < size; i++) {
      questions.push({
        question: document.querySelector('#question-title').textContent,
        options: [...document.querySelectorAll('.option-text')].map(option => option.textContent),
      });
      if (i + 1 < size) {
        next.click();
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }
    return questions;
  }, bank.length);
  expect(displayed).toEqual(bank.map(({ question, options }) => ({ question, options })));
  await expect(heading(page, 'السؤال ٤٨٠ من ٤٨٠')).toBeVisible();
  await button(page, 'إنهاء الاختبار').click();
  await expect(heading(page, 'نتائج الاختبار')).toBeVisible();
  await expect(page.locator('.result-topic')).toHaveCount(19);
  await expect(page.locator('.score-grid dd')).toHaveText(['٠', '٠', '٤٨٠', '٠']);
  await button(page, 'العودة إلى الموضوعات').click();
  await expect(heading(page, 'موضوعات المراجعة')).toBeInViewport();
  await enter(page, 'المراجعة الشاملة');
  await page.getByRole('radio', { name: 'ترتيب عشوائي' }).check();
  await button(page, 'بدء محاولة جديدة').click();
  await jump(page, '٤٨٠');
  await expect(heading(page, 'السؤال ٤٨٠ من ٤٨٠')).toBeVisible();
  const before = await active(page);
  expect(new Set(before.items.map(item => item.id))).toEqual(new Set(bank.map(row => row.id)));
  expect(before.items.map(item => item.id)).not.toEqual(bank.map(row => row.id));
  await page.reload();
  await expect(answer(page)).toHaveText(byId.get(before.items[479].id).question);
  expect(await active(page)).toEqual(before);
});

test('grading, revealing, review lists, scoring, retries, and confirmation use separate states', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.locator('.topic-card').filter({ hasText: bank[0].topic }).click();
  await button(page, 'بدء الاختبار').click();

  await expect(page.getByText('الشرح', { exact: true })).toHaveCount(0);
  await expect(button(page, 'تحقق من الإجابة')).toBeDisabled();
  await button(page, 'إظهار الإجابة').click();
  await expect(page.locator('.feedback-title')).toHaveText('كُشفت الإجابة دون محاولة');
  await expect(page.locator('.feedback')).toContainText(bank[0].explanation);
  await expect(page.locator('.feedback')).toContainText('صفحات المصدر ٤–٥');
  await button(page, 'حفظ للمراجعة').click();
  await expect(button(page, 'حفظ للمراجعة')).toHaveAttribute('aria-pressed', 'true');

  await button(page, 'التالي').click();
  await option(page, bank[1].correctIndex).click();
  await button(page, 'إظهار الإجابة').click();
  await expect(button(page, 'تحقق من الإجابة')).toBeDisabled();
  await expect(page.locator('.feedback-title')).toHaveText('كُشفت الإجابة دون محاولة');
  await expect(page.getByText('أُجيب عن ٠ من ٢٠')).toBeVisible();
  await expect(page.getByText('كُشفت الإجابة عن ٢ دون محاولة')).toBeVisible();
  await button(page, 'تجاوز السؤال').click();

  await option(page, (bank[2].correctIndex + 1) % 4).click();
  await button(page, 'تحقق من الإجابة').click();
  await expect(page.locator('.feedback-title')).toHaveText('إجابة غير صحيحة');
  await button(page, 'إظهار الإجابة').click();
  await expect(page.locator('.feedback-title')).toHaveText('إجابة غير صحيحة');
  await button(page, 'التالي').click();
  await chooseCorrect(page);
  await button(page, 'السابق').click();
  await expect(page.locator('.feedback-title')).toHaveText('إجابة غير صحيحة');
  await expect(page.getByRole('radio').first()).toBeDisabled();
  await button(page, 'إنهاء الاختبار').click();
  await expect(page.locator('.score-grid dd')).toHaveText(['١', '١', '١٦', '٢']);
  await expect(page.locator('.score-rates dd')).toHaveText(['٥٪', '٥٠٪']);
  await expect(page.locator('.result-topic')).toHaveCount(1);
  await button(page, 'إعادة الأسئلة الخاطئة').click();
  await expect(heading(page, 'السؤال ١ من ١')).toBeVisible();
  await expect(answer(page)).toHaveText(bank[2].question);
  await button(page, 'إنهاء الاختبار').click();
  await button(page, 'إعادة الاختبار').click();
  await expect(page.locator('.feedback')).toHaveCount(0);
  await button(page, 'الرئيسية').click();

  await enter(page, 'مراجعة الأخطاء');
  await expect(page.locator('.question-list li')).toHaveCount(1);
  await expect(page.locator('.question-list')).toContainText(bank[2].question);
  await button(page, 'بدء المراجعة').click();
  await chooseCorrect(page);
  await button(page, 'الرئيسية').click();
  await enter(page, 'مراجعة الأخطاء');
  await expect(page.locator('.empty-message')).toBeVisible();

  await button(page, 'الرئيسية').click();
  await enter(page, 'الأسئلة غير المجاب عنها');
  await expect(page.locator('.question-list li')).toHaveCount(478);
  await expect(page.locator('.question-list li').first()).toContainText(bank[0].question);
  await button(page, 'بدء المراجعة').click();
  await expect(heading(page, 'السؤال ١ من ٤٧٨')).toBeVisible();

  await button(page, 'الرئيسية').click();
  await enter(page, 'الأسئلة المحفوظة');
  await expect(page.locator('.question-list li')).toHaveCount(1);
  await page.locator('.question-list button').first().click();
  await expect(answer(page)).toHaveText(bank[0].question);
  await button(page, 'حفظ للمراجعة').click();
  await button(page, 'الرئيسية').click();
  await enter(page, 'الأسئلة المحفوظة');
  await expect(page.locator('.empty-message')).toBeVisible();

  await button(page, 'تصفير التقدّم').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await button(page, 'إلغاء').click();
  expect(Object.keys((await data(page)).grades)).toHaveLength(2);
  await button(page, 'تصفير التقدّم').click();
  await button(page, 'تأكيد تصفير التقدّم').click();
  await expect(heading(page, 'مراجعة اللغة العربية')).toBeVisible();
  expect(Object.keys((await data(page)).sessions)).toHaveLength(0);
  expect(Object.keys((await data(page)).grades)).toHaveLength(0);
  await expect(page.locator('.topic-card')).toHaveCount(19);
  await enter(page, 'الأسئلة غير المجاب عنها');
  await expect(page.locator('.question-list li')).toHaveCount(480);
});

test('mobile RTL, Arabic text and keyboard controls work with dark mode and corrupt storage', async ({ page }, testInfo) => {
  const requests = [];
  const errors = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('desktop.png') });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: testInfo.outputPath('mobile.png') });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveCSS('direction', 'rtl');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(await page.locator('body').innerText()).not.toMatch(/\p{Script=Latin}/u);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'انتقل إلى المحتوى' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'انتقل إلى المحتوى' })).toHaveCSS('outline-style', 'solid');
  await button(page, 'الوضع الداكن').click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await button(page, 'متابعة الدراسة').click();
  await button(page, 'بدء المراجعة').click();
  await expect(page.locator('.option-letter')).toHaveText(['أ', 'ب', 'ج', 'د']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const correct = page.getByRole('radio').nth(bank[0].correctIndex);
  await correct.focus();
  await page.keyboard.press('Space');
  await expect(correct).toBeChecked();
  await button(page, 'تحقق من الإجابة').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.feedback-title')).toHaveText('إجابة صحيحة');
  expect(await page.title()).not.toMatch(/\p{Script=Latin}/u);
  expect(await page.locator('body').innerText()).not.toMatch(/\p{Script=Latin}/u);
  await page.screenshot({ path: testInfo.outputPath('mobile-dark-quiz.png') });
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.feedback-title')).toHaveText('إجابة صحيحة');
  await page.evaluate(() => localStorage.setItem('midad-study-v1', '{{غير صالح'));
  await page.reload();
  await expect(heading(page, 'مراجعة اللغة العربية')).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(requests.every(url => url.startsWith('http://127.0.0.1:4173/'))).toBe(true);
  expect(errors).toEqual([]);
});
