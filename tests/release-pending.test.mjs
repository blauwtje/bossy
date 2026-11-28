import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT as REPO, tempDir } from './harness.mjs';

function pending(changelog) {
  const root = tempDir('release-pending-');
  for (const file of ['scripts/release-pending.mjs', 'scripts/lib/changelog.mjs', 'scripts/lib/root.mjs']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(path.join(REPO, file), path.join(root, file));
  }
  fs.writeFileSync(path.join(root, 'CHANGELOG.md'), changelog);
  return spawnSync(process.execPath, [path.join(root, 'scripts/release-pending.mjs')], { encoding: 'utf8' });
}

test('release-pending prints yes when Unreleased holds an entry', () => {
  assert.equal(pending('## Unreleased\n\n### Added\n- a change\n\n## 1.0.0 - 2026-01-01\n').stdout, 'yes\n');
});

test('release-pending prints no when Unreleased is empty', () => {
  assert.equal(pending('## Unreleased\n\n## 1.0.0 - 2026-01-01\n').stdout, 'no\n');
});

test('release-pending fails and names the file when the Unreleased heading is missing', () => {
  const run = pending('## 1.0.0 - 2026-01-01\n');
  assert.notEqual(run.status, 0);
  assert.equal(run.stdout, '');
  assert.match(run.stderr, /CHANGELOG\.md has no "## Unreleased" heading/);
});
