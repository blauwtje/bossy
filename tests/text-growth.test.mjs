import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { checkTextGrowth } from '../scripts/checks/text-growth.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { gitText } from '#git';
import { tempDir, writeFiles } from './harness.mjs';

const changelog = (...entries) => `# Changelog\n\n## Unreleased\n\n### Changed\n${entries.join('\n')}\n\n## 1.0.0 - 2026-01-01\n`;
const BASE_FILES = {
  'agents/builder.md': 'one\ntwo\nthree\n',
  'skills/build/SKILL.md': 'four\nfive\n',
  'evals/build-red-first/case.yaml': 'name: build-red-first\n',
  'evals-cost/build-dependent-tests/case.yaml': 'name: build-dependent-tests\n',
  'evals-cost/data/notes.txt': 'not a case\n',
  'CHANGELOG.md': changelog('- old line about `build-red-first`')
};
const GROWN = { 'agents/builder.md': 'one\ntwo\nthree\nmore\nagain\n' };

function commitAll(root) {
  gitText(root, ['add', '-A']);
  gitText(root, ['-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', 'commit', '-q', '-m', 'commit']);
}

function repositoryAtMain({ originMain = true } = {}) {
  const root = tempDir('text-growth-');
  gitText(root, ['init', '-q', '-b', 'main']);
  writeFiles(root, BASE_FILES);
  commitAll(root);
  if (originMain) gitText(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return root;
}

function outcome(root) {
  const results = [];
  checkTextGrowth({ result: (status, name, detail) => results.push({ status, name, detail }) }, createRepository(root));
  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'text growth');
  return results[0];
}

const outcomeAfter = (files) => outcome(writeFiles(repositoryAtMain(), files));

test('growth without proof fails and names each grown file with its net lines', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'skills/build/SKILL.md': 'four\nfive\nsix\n' });
  assert.equal(status, 'FAIL');
  assert.match(detail, /agents\/builder\.md \+2, skills\/build\/SKILL\.md \+1/);
  assert.match(detail, /add or update an eval case\.yaml, or name an existing case in a new ## Unreleased line with its result/);
});

test('growth plus a changed case.yaml passes and names it', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'evals/build-red-first/case.yaml': 'name: build-red-first\nwhy: x\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /evals\/build-red-first\/case\.yaml/);
});

test('growth plus an untracked new case.yaml passes', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'evals-cost/new-case/case.yaml': 'name: new-case\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /evals-cost\/new-case\/case\.yaml/);
});

test('a deleted case.yaml is no proof', () => {
  const root = writeFiles(repositoryAtMain(), GROWN);
  rmSync(path.join(root, 'evals/build-red-first/case.yaml'));
  assert.equal(outcome(root).status, 'FAIL');
});

test('growth plus a new Unreleased line naming an existing case passes', () => {
  const { status, detail } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- grew, `build-dependent-tests` 3/3') });
  assert.equal(status, 'PASS');
  assert.match(detail, /## Unreleased line naming `build-dependent-tests`/);
});

test('an Unreleased line that already existed at origin/main does not count', () => {
  const { status } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- old line about `build-red-first`', '- a line naming no case') });
  assert.equal(status, 'FAIL');
});

test('a line naming a directory that is not a case does not count', () => {
  const { status } = outcomeAfter({ ...GROWN, 'CHANGELOG.md': changelog('- grew, `data` and `no-such-case`') });
  assert.equal(status, 'FAIL');
});

test('text moved between two counted files passes', () => {
  const { status } = outcomeAfter({ 'agents/builder.md': 'one\n', 'skills/build/SKILL.md': 'four\nfive\ntwo\nthree\n' });
  assert.equal(status, 'PASS');
});

test('a shrink passes', () => {
  const { status, detail } = outcomeAfter({ 'agents/builder.md': 'one\n' });
  assert.equal(status, 'PASS');
  assert.match(detail, /no net growth/);
});

test('an untracked new skill file counts all its lines', () => {
  const { status, detail } = outcomeAfter({ 'skills/build/references/new.md': 'a\nb\nc\n' });
  assert.equal(status, 'FAIL');
  assert.match(detail, /skills\/build\/references\/new\.md \+3/);
});

test('committed growth on a branch still counts against the merge base', () => {
  const root = writeFiles(repositoryAtMain(), GROWN);
  gitText(root, ['checkout', '-q', '-b', 'topic']);
  commitAll(root);
  assert.equal(outcome(root).status, 'FAIL');
});

test('no origin/main gives UNRUN', () => {
  const { status, detail } = outcome(repositoryAtMain({ originMain: false }));
  assert.equal(status, 'UNRUN');
  assert.match(detail, /origin\/main/);
});
