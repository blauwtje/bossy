import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { checkSkillSize } from '../scripts/checks/skill-size.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { checkOutcome } from './check-outcome.mjs';
import { tempDir, writeFiles } from './harness.mjs';

const lines = (count) => Array.from({ length: count }, (_, index) => `line ${index}`).join('\n');

const run = (files) => checkOutcome(checkSkillSize, files);

test('a SKILL.md of 500 lines passes', () => {
  const result = run({ 'skills/a/SKILL.md': lines(500) });
  assert.equal(result.ok, true, result.detail);
});

test('a SKILL.md of 501 lines fails and names its count', () => {
  const result = run({ 'skills/a/SKILL.md': lines(501) });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md holds 501 lines/);
});

test('a reference file beside SKILL.md is allowed and not counted', () => {
  const result = run({ 'skills/a/SKILL.md': lines(400), 'skills/a/references/more.md': lines(400) });
  assert.equal(result.ok, true, result.detail);
});

test('a skill naming x.mjs fails, in a reference file too', () => {
  const result = run({ 'skills/a/SKILL.md': 'text', 'skills/a/references/more.md': 'run x.mjs now' });
  assert.match(result.detail, /skills\/a\/references\/more\.md names the script x\.mjs/);
});

test('a skill may name rules.mjs and no other script', () => {
  const allowed = run({ 'skills/a/SKILL.md': 'run rules.mjs now' });
  assert.equal(allowed.ok, true, allowed.detail);
  const other = run({ 'skills/a/SKILL.md': 'run rules.mjs and x.mjs' });
  assert.equal(other.ok, false);
  assert.match(other.detail, /names the script x\.mjs/);
  assert.doesNotMatch(other.detail, /rules\.mjs/);
});

test('a skill may name orchestrate-prompt.mjs', () => {
  const result = run({ 'skills/a/SKILL.md': 'run node orchestrate-prompt.mjs now' });
  assert.equal(result.ok, true, result.detail);
});

test('a non-markdown file in a skill folder fails', () => {
  const result = run({ 'skills/a/SKILL.md': 'text', 'skills/a/run.txt': 'text' });
  assert.match(result.detail, /skills\/a\/run\.txt is not a \.md file/);
});

test('a skill folder without SKILL.md fails', () => {
  const result = run({ 'skills/a/references/more.md': 'text' });
  assert.equal(result.ok, false);
  assert.match(result.detail, /skills\/a\/SKILL\.md is missing/);
});

function gitRepositoryWith(files) {
  const root = writeFiles(tempDir('bossy-skill-size-git-'), { '.gitignore': '.DS_Store\n', ...files });
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' });
  return createRepository(root);
}

function sizeCheckOf(repository) {
  let outcome;
  const assert = (ok, name, details) => { outcome = { status: ok ? 'PASS' : 'FAIL', detail: ok ? details.pass : details.fail }; };
  checkSkillSize({ assert }, repository);
  return outcome;
}

test('a git-ignored file in a skill folder is not listed, an untracked one is', () => {
  const ignored = sizeCheckOf(gitRepositoryWith({ 'skills/a/SKILL.md': 'text', 'skills/a/.DS_Store': 'x', 'skills/.DS_Store': 'x' }));
  assert.equal(ignored.status, 'PASS', ignored.detail);
  const stray = sizeCheckOf(gitRepositoryWith({ 'skills/a/SKILL.md': 'text', 'skills/a/.DS_Store': 'x', 'skills/a/notes.txt': 'x' }));
  assert.equal(stray.status, 'FAIL');
  assert.match(stray.detail, /skills\/a\/notes\.txt is not a \.md file/);
  assert.doesNotMatch(stray.detail, /DS_Store/);
});

test('outside a git repository a file under a dot-folder is not listed', () => {
  const root = tempDir();
  writeFiles(root, { 'skills/a/SKILL.md': 'text', 'skills/.cache/x.md': 'x' });
  const repository = createRepository(root);
  const listed = repository.walk(`${root}/skills`, () => true);
  assert.deepEqual(listed.map(repository.relative), ['skills/a/SKILL.md']);
});
