import { assertNoProblems } from '../lib/report.mjs';
import { textHits } from '../lib/text-hits.mjs';
import { isModule } from '../lib/repository.mjs';

const COMMENT_LINE = /^\s*(?:\/\/|\/\*)/;
const CODE_FOLDER = /^(?:scripts|tests)\//;

const hitsOfLine = (line) => (COMMENT_LINE.test(line) ? ['is a comment line'] : []);

export function checkNoComments(report, repository) {
  const { hits, inspected } = textHits(repository, hitsOfLine, (entry) => isModule(entry) && CODE_FOLDER.test(entry));
  assertNoProblems(report, hits, inspected, 'no comments', 'no script or test holds a comment line');
}
