import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const RULE_FILES = ['BASE.md', 'CODE.md', '.claude/CLAUDE.md', '.claude/landing.md', 'CONTRIBUTING.md'];
const WORD_LIMIT = 25;
const FENCE = /^```/;
const MARKER = /^(?:- |\d+\. )/;
const SENTENCE_END = /(?<=[.!?])\s+/;

function longSentences(repository, file) {
  let inFence = false;
  return repository.lines(file).flatMap((line, index) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return [];
    }
    if (inFence || line.startsWith('|')) return [];
    return line.replace(MARKER, '').split(SENTENCE_END)
      .map((sentence) => sentence.split(/\s+/).filter(Boolean).length)
      .filter((words) => words > WORD_LIMIT)
      .map((words) => `${repository.relative(file)}:${index + 1} ${words} words`);
  });
}

export function checkSentenceLength(report, repository) {
  const files = RULE_FILES.map((file) => repository.join(file)).filter((file) => fs.existsSync(file));
  assertNoProblems(report, files.flatMap((file) => longSentences(repository, file)), files.length, 'sentence length', `every rule sentence holds at most ${WORD_LIMIT} words`);
}
