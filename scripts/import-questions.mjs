import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = new URL('../Arabic_Midterm_MCQ_Bank_and_Codex_Prompt.md', import.meta.url);
const destination = new URL('../src/data/questions.json', import.meta.url);

export function parseBank(markdown) {
  const blocks = [...markdown.matchAll(/^```jsonl[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gm)];
  const questions = blocks.flatMap(([, body]) => body.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)));
  if (blocks.length !== 19 || questions.length !== 480) {
    throw new Error(`عدد كتل الأسئلة أو سجلاتها غير مطابق: ${blocks.length}، ${questions.length}`);
  }
  return questions;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const questions = parseBank(await readFile(source, 'utf8'));
  await mkdir(new URL('.', destination), { recursive: true });
  await writeFile(destination, `[\n${questions.map(question => `  ${JSON.stringify(question)}`).join(',\n')}\n]\n`);
  console.log('تم استيراد ٤٨٠ سؤالًا من ١٩ كتلة.');
}
