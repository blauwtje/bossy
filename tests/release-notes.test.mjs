import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT as REPO, tempDir } from './harness.mjs';

function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

function git(root, ...args) {
  const run = spawnSync('git', ['-C', root, '-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
}

function releasedCheckout() {
  const root = tempDir('release-notes-');
  for (const file of ['scripts/release-notes.mjs', 'scripts/lib/changelog.mjs', 'scripts/lib/root.mjs', 'scripts/lib/git.mjs']) {
    write(root, file, fs.readFileSync(path.join(REPO, file), 'utf8'));
  }
  write(root, 'package.json', JSON.stringify({
    type: 'module',
    imports: { '#git': './scripts/lib/git.mjs' },
    repository: 'https://example.com/jane/app.git'
  }));
  write(root, 'CHANGELOG.md', '# Changelog\n\n## Unreleased\n\n## 1.0.0 - 2026-01-01\n\n### Added\n- first\n');
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'chore: first');
  git(root, 'tag', 'v1.0.0');
  write(root, 'CHANGELOG.md', '# Changelog\n\n## Unreleased\n\n## 1.1.0 - 2026-02-02\n\n### Fixed\n- the zebra bug\n\n## 1.0.0 - 2026-01-01\n\n### Added\n- first\n');
  git(root, 'commit', '-q', '-am', 'fix: zebra (#42)');
  git(root, 'tag', 'v1.1.0');
  return root;
}

test('release notes list the section entry with its pull request and link the diff from the previous tag', () => {
  const root = releasedCheckout();
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/release-notes.mjs'), '1.1.0'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /## Fixed\n\n- the zebra bug \(#42\)/);
  assert.match(run.stdout, /Full diff: \[v1\.0\.0\.\.\.v1\.1\.0\]\(https:\/\/example\.com\/jane\/app\/compare\/v1\.0\.0\.\.\.v1\.1\.0\)/);
});

test('release notes fail when the changelog has no section for the version', () => {
  const root = releasedCheckout();
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/release-notes.mjs'), '9.9.9'], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /no "## 9\.9\.9 - <date>" section/);
});
