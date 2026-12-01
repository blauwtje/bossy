import { assertNoProblems } from '../lib/report.mjs';
import { textHits } from '../lib/text-hits.mjs';

const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;

const codePoint = (character) => `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

const hitsOfLine = (line) => [...line]
  .filter((character) => INVISIBLE.test(character))
  .map(codePoint);

export function checkInvisibleUnicode(report, repository) {
  const { hits, inspected } = textHits(repository, hitsOfLine);
  assertNoProblems(report, hits, inspected, 'invisible unicode', 'no shipped file holds an invisible or bidi character');
}
