import { assertNoProblems } from '../lib/report.mjs';
import { textHits } from '../lib/text-hits.mjs';

const hitsOfLine = (line) => (line.includes('\u2014') ? ['em-dash'] : []);

export function checkEmDash(report, repository) {
  const { hits, inspected } = textHits(repository, hitsOfLine);
  assertNoProblems(report, hits, inspected, 'em dash', 'no shipped file holds an em-dash');
}
