import { assertNoProblems } from '../lib/report.mjs';

const MENTION = /\bcode-review\b/;
const LEVEL = /\blevel\s+`?(?:low|medium|high|xhigh|max)\b/;

export function checkReviewLevel(report, repository) {
  const files = [
    ...repository.everySkillFile(),
    ...repository.markdownIn('agents')
  ];
  const problems = [];
  let mentions = 0;
  for (const file of files) {
    repository.lines(file).forEach((line, index) => {
      if (!MENTION.test(line)) return;
      mentions += 1;
      if (!LEVEL.test(line)) problems.push(`${repository.relative(file)}:${index + 1} names code-review without a level`);
    });
  }
  assertNoProblems(
    report,
    problems,
    mentions,
    'review level',
    'every line that names code-review also names a level (low, medium, high, xhigh or max)'
  );
}
