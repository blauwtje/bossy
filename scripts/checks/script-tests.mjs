import { assertNoProblems } from '../lib/report.mjs';

const SCRIPT = /^scripts\/(?:checks\/)?[^/]+\.mjs$/;
const TEST = /^tests\/[^/]+\.test\.mjs$/;

export function checkScriptTests(report, repository) {
  const scripts = repository.listedFiles((entry) => SCRIPT.test(entry)).map(repository.relative);
  const testText = repository.listedFiles((entry) => TEST.test(entry)).map(repository.text).join('\n');
  const untested = scripts.filter((script) => !testText.includes(script));
  assertNoProblems(report, untested.map((script) => `${script} has no test`), scripts.length, 'script tests', 'every script appears in a test');
}
