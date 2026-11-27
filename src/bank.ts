import data from './data/questions.json' with { type: 'json' };

export interface Question {
  id: string;
  chapter: string;
  topic: string;
  topicId: string;
  sourcePages: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface Topic {
  id: string;
  title: string;
  chapter: string;
  questions: Question[];
}

export const questions: Question[] = data;
export const questionById = new Map(questions.map(question => [question.id, question]));
export const topicById = new Map<string, Topic>();

for (const question of questions) {
  let topic = topicById.get(question.topicId);
  if (!topic) {
    topic = { id: question.topicId, title: question.topic, chapter: question.chapter, questions: [] };
    topicById.set(topic.id, topic);
  }
  topic.questions.push(question);
}

export const topics = [...topicById.values()];
export const chapters = [...new Set(questions.map(question => question.chapter))].map(title => ({
  title,
  topics: topics.filter(topic => topic.chapter === title),
  questions: questions.filter(question => question.chapter === title),
}));

const numbers = new Intl.NumberFormat('ar-u-nu-arab', { useGrouping: false });
export const number = (value: number) => numbers.format(value);
export const pages = (value: string) => value.replace(/[0-9]+/g, digits => number(Number(digits)));

export function parsePosition(value: string) {
  const digits = value.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
  return /^[0-9]+$/.test(digits) ? Number(digits) : NaN;
}
