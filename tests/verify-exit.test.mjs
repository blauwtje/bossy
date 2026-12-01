import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT } from './harness.mjs';

test('a check that could not run makes the verifier exit 1', () => {
  const run = spawnSync(process.execPath, ['scripts/verify.mjs', '--static'], {
    cwd: REPOSITORY_ROOT,
    env: { PATH: '/usr/bin:/bin' },
    encoding: 'utf8'
  });
  assert.match(run.stdout, /UNRUN=1\b/, run.stdout);
  assert.equal(run.status, 1, run.stdout);
});
