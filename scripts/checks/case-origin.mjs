import { assertNoProblems } from '../lib/report.mjs';

export const CASE = /^evals(?:-cost)?\/[^/]+\/case\.yaml$/;
const ORIGIN = /^why:[ \t]*(.*)$/m;
const QUOTED = /^(["'])(.*)\1$/;
const NO_ORIGIN = /^(?:$|unknown\b)/i;

function originOf(text) {
  const raw = ORIGIN.exec(text)?.[1].trim() ?? '';
  return (QUOTED.exec(raw)?.[2] ?? raw).trim();
}

export function checkCaseOrigin(report, repository) {
  const cases = repository.listedFiles((entry) => CASE.test(entry)).map((file) => repository.relative(file));
  const problems = cases.filter((file) => NO_ORIGIN.test(originOf(repository.text(repository.join(file))))).map((file) => `${file} has no origin (name the real failure in why:, or write "synthetic, no failure on record")`);
  assertNoProblems(report, problems, cases.length, 'case origin', 'every eval case names its origin in a why: line');
}
