import { createRepository } from '../scripts/lib/repository.mjs';
import { tempDir, writeFiles } from './harness.mjs';

function recorder() {
  const results = [];
  const result = (status, name, detail) => results.push({ status, name, detail });
  return {
    results,
    result,
    assert: (ok, name, details) => result(ok ? 'PASS' : 'FAIL', name, ok ? details.pass : details.fail)
  };
}

function recordedResults(check, files) {
  const report = recorder();
  check(report, createRepository(writeFiles(tempDir('bossy-check-red-'), files)));
  return report.results;
}

export function checkOutcome(check, files) {
  const results = recordedResults(check, files);
  if (results.length !== 1) throw new Error(`checkOutcome expected 1 result, got ${results.length}`);
  const [first] = results;
  return { ok: first.status === 'PASS', detail: first.detail };
}

export function failures(check, files) {
  return recordedResults(check, files).filter((entry) => entry.status === 'FAIL');
}
