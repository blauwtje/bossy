import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const SENTENCE_FILES = ['rules/BASE.md', 'rules/CODE.md'];
const FORMAT_FILES = {
  'rules/BASE.md': 485,
  'rules/CODE.md': 485,
};
const RULES_SKILL = 'rules/SKILL.md';
const SENTENCE_LIMIT = 25;
const BULLET_MEDIAN_LIMIT = 12;
const FENCE = /^```/;
const MARKER = /^(?:- |\d+\. )/;
const SENTENCE_END = /(?<=[.!?])\s+/;

const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function ruleLines(repository, file) {
  let inFence = false;
  return repository.lines(file).flatMap((line, index) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return [];
    }
    return inFence || line.startsWith('|') ? [] : [{ text: line, number: index + 1 }];
  });
}

function longSentences(repository, file) {
  return ruleLines(repository, file).flatMap(({ text, number }) => text.replace(MARKER, '').split(SENTENCE_END)
    .map(countWords)
    .filter((words) => words > SENTENCE_LIMIT)
    .map((words) => `${repository.relative(file)}:${number} ${words} words`));
}

function formatProblems(repository, file, wordCap) {
  const name = repository.relative(file);
  const bulletWords = ruleLines(repository, file)
    .filter(({ text }) => MARKER.test(text))
    .map(({ text }) => countWords(text.replace(MARKER, '')));
  const fileWords = countWords(fs.readFileSync(file, 'utf8'));
  const problems = [];
  if (bulletWords.length > 0 && median(bulletWords) > BULLET_MEDIAN_LIMIT) {
    problems.push(`${name} bullet median ${median(bulletWords)} > ${BULLET_MEDIAN_LIMIT}`);
  }
  if (fileWords > wordCap) problems.push(`${name} words ${fileWords} > ${wordCap}`);
  return problems;
}

export function checkRuleFormat(report, repository) {
  const exists = (name) => fs.existsSync(repository.join(name));
  const sentenceFiles = [...new Set([...SENTENCE_FILES, ...Object.keys(FORMAT_FILES)])].filter(exists).map((name) => repository.join(name));
  const formatFiles = Object.entries(FORMAT_FILES).filter(([name]) => exists(name));
  const problems = [
    ...(exists(RULES_SKILL) ? [`${RULES_SKILL} must not exist: rules/ holds no skill`] : []),
    ...sentenceFiles.flatMap((file) => longSentences(repository, file)),
    ...formatFiles.flatMap(([name, wordCap]) => formatProblems(repository, repository.join(name), wordCap))
  ];
  assertNoProblems(report, problems, sentenceFiles.length, 'rule format', `every rule sentence holds at most ${SENTENCE_LIMIT} words and each listed file keeps its bullet median and word cap, and rules/ holds no SKILL.md`);
}
