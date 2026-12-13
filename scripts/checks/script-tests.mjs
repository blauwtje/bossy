import { assertNoProblems } from '../lib/report.mjs';

const SCRIPT = /^scripts\/(?:(?:checks|hooks)\/)?[^/]+\.mjs$/;
const CHECK = /^scripts\/checks\//;
const TEST = /^tests\/[^/]+\.test\.mjs$/;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isImported(testText, script) {
  return new RegExp(`(?:from|import)\\s*['"][^'"]*${escapeRegExp(script)}['"]`).test(testText);
}

export function checkScriptTests(report, repository) {
  const scripts = repository.listedFiles((entry) => SCRIPT.test(entry)).map(repository.relative);
  const testText = repository.listedFiles((entry) => TEST.test(entry)).map(repository.text).join('\n');
  const untested = scripts.filter((script) => !(CHECK.test(script) ? isImported(testText, script) : testText.includes(script)));
  assertNoProblems(report, untested.map((script) => `${script} has no test`), scripts.length, 'script tests', 'every script appears in a test');
}
