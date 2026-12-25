import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/check.mjs');

function check(testCode, verifyCode) {
  const root = writeFiles(tempDir('check with spaces '), {
    'package.json': JSON.stringify({ scripts: { test: `node -e "console.log('TESTS RAN');process.exit(${testCode})"` } }),
    'scripts/verify.mjs': `console.log('VERIFIER RAN'); process.exit(${verifyCode});`
  });
  return spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
}

for (const [testCode, verifyCode, expected] of [[0, 0, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]]) {
  test(`tests exiting ${testCode} and the verifier exiting ${verifyCode} make the check exit ${expected}, with both outputs shown`, () => {
    const run = check(testCode, verifyCode);
    assert.equal(run.status, expected, run.stdout + run.stderr);
    assert.match(run.stdout, /TESTS RAN/);
    assert.match(run.stdout, /VERIFIER RAN/);
  });
}
