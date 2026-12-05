import { assertNoProblems } from '../lib/report.mjs';
import { isModule } from '../lib/repository.mjs';

const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const COMMENT_LINE = /^\s*(?:\/\/|\/\*)/;
const CODE_FOLDER = /^(?:scripts|tests)\//;
const SEPARATOR = String.raw`(?:\\\\|\\|/)`;
const PERSONAL_PATH = new RegExp(
  String.raw`(?<![\w.~/-])(?:/Users/|/home/|[A-Za-z]:${SEPARATOR}Users${SEPARATOR})([A-Za-z0-9._-]+)`,
  'gi'
);
const PLACEHOLDERS = new Set(['user', 'username', 'you', 'name', 'example', 'runner', 'shared', 'public']);

const codePoint = (character) => `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

const TEXT_RULES = [
  {
    name: 'invisible unicode',
    pass: 'no shipped file holds an invisible or bidi character',
    hitsOfLine: (line) => [...line].filter((character) => INVISIBLE.test(character)).map(codePoint)
  },
  {
    name: 'em dash',
    pass: 'no shipped file holds an em-dash',
    hitsOfLine: (line) => (line.includes('\u2014') ? ['em-dash'] : [])
  },
  {
    name: 'personal paths',
    pass: 'no shipped file holds a personal absolute path',
    hitsOfLine: (line) => [...line.matchAll(PERSONAL_PATH)]
      .filter((match) => !PLACEHOLDERS.has(match[1].toLowerCase()))
      .map((match) => match[0])
  },
  {
    name: 'no comments',
    pass: 'no script or test holds a comment line',
    hitsOfLine: (line) => (COMMENT_LINE.test(line) ? ['is a comment line'] : []),
    keep: (entry) => isModule(entry) && CODE_FOLDER.test(entry)
  }
];

function hitsInFile(repository, file, hitsOfLine) {
  const text = repository.text(file);
  if (text.includes('\0')) return [];
  return text.split('\n').flatMap((line, index) => hitsOfLine(line)
    .map((hit) => `${repository.relative(file)}:${index + 1} ${hit}`));
}

export function checkTextRules(report, repository) {
  for (const { name, pass, hitsOfLine, keep = () => true } of TEXT_RULES) {
    const files = repository.listedFiles(keep);
    const hits = files.flatMap((file) => hitsInFile(repository, file, hitsOfLine));
    assertNoProblems(report, hits, files.length, name, pass);
  }
}
