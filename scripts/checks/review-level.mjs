import { assertNoProblems } from '../lib/report.mjs';

const CALL = /\bcode-review\b.*\bskill\b|\bskill\b.*\bcode-review\b/;
const LEVEL = /\blevel\s+`?(?:low|medium|high|xhigh)\b/;

export function checkReviewLevel(report, repository) {
  const files = [
    ...repository.everySkillFile(),
    ...repository.markdownIn('agents')
  ];
  const problems = [];
  let calls = 0;
  for (const file of files) {
    repository.lines(file).forEach((line, index) => {
      if (!/\b(?:run|use|invoke)\b/i.test(line) || !CALL.test(line)) return;
      calls += 1;
      if (!LEVEL.test(line)) problems.push(`${repository.relative(file)}:${index + 1} runs code-review without a level`);
    });
  }
  assertNoProblems(
    report,
    problems,
    calls,
    'review level',
    'every line that runs the code-review skill names a level (low, medium, high or xhigh)'
  );
}
