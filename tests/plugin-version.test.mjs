import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkPluginVersion } from '../scripts/checks/plugin-version.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { gitText } from '#git';
import { failures } from './check-outcome.mjs';
import { tempDir } from './harness.mjs';

const CHANGELOG = '# Changelog\n\n## Unreleased\n\n### Fixed\n- a fix\n';

function manifests(version, description = 'a plugin') {
  const json = JSON.stringify({ name: 'exo', version, description, plugins: [{ name: 'exo', version, description }] });
  return { 'package.json': json, '.claude-plugin/plugin.json': json, '.claude-plugin/marketplace.json': json };
}

function write(root, files) {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
}

function commit(root, files) {
  write(root, files);
  gitText(root, ['add', '-A']);
  gitText(root, ['-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', 'commit', '-q', '-m', 'commit']);
}

function repositoryAtMain(version, extra = {}) {
  const root = tempDir('plugin-version-');
  gitText(root, ['init', '-q', '-b', 'main']);
  commit(root, { ...manifests(version), ...extra });
  gitText(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return root;
}

function outcome(root) {
  const results = [];
  checkPluginVersion({ result: (status, name, detail) => results.push({ status, detail }) }, createRepository(root));
  return results[0];
}

test('plugin version fails on a manifest that is not valid JSON', () => {
  const [failure] = failures(checkPluginVersion, {
    'package.json': '{}',
    '.claude-plugin/plugin.json': '{',
    '.claude-plugin/marketplace.json': '{}'
  });
  assert.match(failure.detail, /not valid JSON/);
});

test('plugin version passes when the tree matches an unchanged origin/main', () => {
  const { status, detail } = outcome(repositoryAtMain('1.0.0'));
  assert.equal(status, 'PASS');
  assert.match(detail, /every manifest carries 1\.0\.0, matching an unchanged origin\/main/);
});

test('plugin version fails when the manifests disagree', () => {
  const root = repositoryAtMain('1.0.0');
  write(root, { 'package.json': manifests('1.0.1')['package.json'] });
  const { status, detail } = outcome(root);
  assert.equal(status, 'FAIL');
  assert.match(detail, /plugin\.json carries 1\.0\.0 but package\.json carries 1\.0\.1/);
});

test('plugin version fails below origin/main when the fork point carried another version', () => {
  const root = tempDir('plugin-version-');
  gitText(root, ['init', '-q', '-b', 'main']);
  commit(root, manifests('0.9.0'));
  commit(root, manifests('1.1.0'));
  gitText(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  gitText(root, ['checkout', '-q', '-b', 'topic', 'HEAD~1']);
  commit(root, manifests('1.0.0'));
  const { status, detail } = outcome(root);
  assert.equal(status, 'FAIL');
  assert.match(detail, /every manifest carries 1\.0\.0, below origin\/main at 1\.1\.0/);
});

test('plugin version passes when the changes wait under Unreleased', () => {
  const root = repositoryAtMain('1.0.0', { 'CHANGELOG.md': CHANGELOG });
  write(root, { 'notes.txt': 'new' });
  const { status, detail } = outcome(root);
  assert.equal(status, 'PASS');
  assert.match(detail, /the changes since origin\/main wait under ## Unreleased/);
});

test('plugin version fails on main when the tree differs and Unreleased is empty', () => {
  const root = repositoryAtMain('1.0.0', { 'CHANGELOG.md': '# Changelog\n\n## Unreleased\n' });
  write(root, { 'notes.txt': 'new' });
  const { status, detail } = outcome(root);
  assert.equal(status, 'FAIL');
  assert.match(detail, /the tree differs from origin\/main while CHANGELOG\.md has nothing under ## Unreleased/);
});
