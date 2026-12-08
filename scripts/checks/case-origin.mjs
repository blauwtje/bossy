import { assertNoProblems } from '../lib/report.mjs';

const CASE = /^evals(?:-cost)?\/[^/]+\/case\.yaml$/;
const ORIGIN = /^why:[ \t]*(.*)$/m;
const QUOTED = /^(["'])(.*)\1$/;

// The origin sits in case.yaml, not prompt.md, because the model reads prompt.md.
function originOf(text) {
  const raw = ORIGIN.exec(text)?.[1].trim() ?? '';
  return (QUOTED.exec(raw)?.[2] ?? raw).trim();
}

export function checkCaseOrigin(report, repository) {
  const cases = repository.listedFiles((entry) => CASE.test(entry)).map((file) => repository.relative(file));
  const problems = cases.filter((file) => originOf(repository.text(repository.join(file))) === '').map((file) => `${file} has no origin (add a non-empty why: line)`);
  assertNoProblems(report, problems, cases.length, 'case origin', 'every eval case names its origin in a why: line');
}
