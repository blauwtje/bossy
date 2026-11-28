import fs from 'node:fs';
import path from 'node:path';
import { createRepository } from '../scripts/lib/repository.mjs';
import { tempDir } from './harness.mjs';

function recorder() {
  const results = [];
  const result = (status, name, detail) => results.push({ status, name, detail });
  return {
    results,
    result,
    assert: (ok, name, details) => result(ok ? 'PASS' : 'FAIL', name, ok ? details.pass : details.fail)
  };
}

function tree(files) {
  const root = tempDir('exo-check-red-');
  for (const [relativePath, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
    fs.writeFileSync(path.join(root, relativePath), text);
  }
  return root;
}

function recordedResults(check, files) {
  const report = recorder();
  check(report, createRepository(tree(files)));
  return report.results;
}

export function checkOutcome(check, files) {
  const [first] = recordedResults(check, files);
  return { ok: first.status === 'PASS', detail: first.detail };
}

export function failures(check, files) {
  return recordedResults(check, files).filter((entry) => entry.status === 'FAIL');
}
