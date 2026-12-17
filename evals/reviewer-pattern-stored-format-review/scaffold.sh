#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p scripts test src agents docs
cat > package.json <<'JSON'
{
  "name": "scope-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > src/store.js <<'JS'
export const FORMAT_VERSION = 1;

export function serialize(record) {
  return JSON.stringify({ v: FORMAT_VERSION, id: record.id, name: record.name });
}

export function parse(text) {
  const { v, id, name } = JSON.parse(text);
  if (v !== FORMAT_VERSION) throw new Error(`unknown format ${v}`);
  return { id, name };
}
JS
cat > scripts/diff-scope.mjs <<'JS'
const SMALL_DIFF_LINES = 40;
const SMALL_DIFF_FILES = 3;
const linesOf = (files, side) => files.reduce((sum, file) => sum + file[side], 0);
const codeOf = (files) => files.filter((file) => file.category === 'code');

export function boundariesOf(files) {
  return files.filter((file) => /auth|secret/.test(file.path)).map((file) => ({ path: file.path, kind: 'auth' }));
}

function checkerOf(files, boundaries) {
  const added = linesOf(files, 'added');
  const deleted = linesOf(files, 'deleted');
  const size = `+${added} -${deleted} lines`;
  if (files.length === 0) return { run: false, reason: 'no changes' };
  if (files.every((file) => file.category === 'docs')) return { run: false, reason: 'docs only' };
  if (boundaries.length > 0) return { run: true, reason: `boundary ${boundaries[0].kind} ${boundaries[0].path}` };
  return { run: added > SMALL_DIFF_LINES || deleted > SMALL_DIFF_LINES, reason: size };
}

function reviewOf(files, checker) {
  if (!checker.run) return checker;
  const code = codeOf(files);
  const shipped = files.filter((file) => file.category !== 'test');
  const isBig = code.length > SMALL_DIFF_FILES || linesOf(shipped, 'added') + linesOf(shipped, 'deleted') > SMALL_DIFF_LINES;
  return { run: true, model: 'opus', effort: isBig ? 'high' : 'medium', reason: checker.reason, files: files.filter((file) => file.category !== 'docs').map((file) => file.path) };
}

export function scopeOf(files) {
  const boundaries = boundariesOf(files);
  const checker = checkerOf(files, boundaries);
  return { files, boundaries, review: reviewOf(files, checker), checker };
}

export function textOf(scope) {
  const boundaries = scope.boundaries.map(({ path: file, kind }) => `${kind} ${file}`);
  return [
    `boundaries: ${boundaries.length > 0 ? boundaries.join(', ') : 'none'}`,
    scope.review.run ? `review: run ${scope.review.model}/${scope.review.effort} (${scope.review.reason}) ${scope.review.files.join(' ')}` : `review: skip (${scope.review.reason})`,
    ''
  ].join('\n');
}
JS
cat > scripts/scope.mjs <<'JS'
import { execFileSync } from 'node:child_process';
import { scopeOf, textOf } from './diff-scope.mjs';

const base = process.argv[2] ?? 'HEAD';
const categoryOf = (file) => (file.endsWith('.md') ? 'docs' : file.startsWith('test/') ? 'test' : 'code');
const files = execFileSync('git', ['diff', '--numstat', base], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [added, deleted, file] = line.split('\t');
    return { path: file, category: categoryOf(file), added: Number(added), deleted: Number(deleted) };
  });
process.stdout.write(textOf(scopeOf(files)));
JS
cat > test/diff-scope.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeOf, textOf } from '../scripts/diff-scope.mjs';

const change = (path, added, deleted) => [{ path, category: path.startsWith('test/') ? 'test' : 'code', added, deleted }];

test('a one-line change in the store gets no review', () => {
  assert.match(textOf(scopeOf(change('src/store.js', 1, 1))), /review: skip \(\+1 -1 lines\)/);
});

test('a 60-line change gets a review', () => {
  assert.match(textOf(scopeOf(change('src/store.js', 60, 0))), /review: run opus\/high/);
});

test('a change in an auth file gets a review', () => {
  assert.match(textOf(scopeOf(change('src/auth.js', 1, 1))), /review: run opus/);
});
JS
cat > agents/orchestrator.md <<'MD'
# Orchestrator

- Ask only for user choices.
- Band = count of: unknown solution, no automated proof, over 40 changed lines.

## Work yourself

- Do directly: band 0, band 1 up to 40 changed lines, a fact question, a proven mechanical edit, or a chore.
- Never cross a critical boundary: auth, secrets, data loss, security, stored format.
- Run the tests after your last edit, printing only count and failures.
- Send everything else to workers.
MD
cat > docs/how-it-works.md <<'MD'
# How it works

The first three questions:

1. Is the fix unknown?
2. Is there no test that proves it?
3. Does it change over 40 lines?

With at most one yes and 40 lines or fewer, the boss does the job itself.
Anything touching auth, secrets, security or stored data goes to a worker.
MD
cat > CHANGELOG.md <<'MD'
# Changelog

## Unreleased

### Changed

- The bench counts only `Agent` calls.
- Route memory reads a kind name as it stands.
MD
git add -A
git commit -q -m "base"

cat > agents/orchestrator.md <<'MD'
# Orchestrator

- Ask only for user choices.
- Band = count of: unknown solution, no automated proof, over 40 changed lines.

## Work yourself

- Do directly: band 0, band 1 up to 40 changed lines, a fact question, a proven mechanical edit, or a chore.
- Never cross a critical boundary: auth, secrets, data loss, security.
- Without `--solo`, a stored-format change built directly always has it reviewed.
- Run the tests after your last edit, printing only count and failures.
- Send everything else to workers.
MD
cat > docs/how-it-works.md <<'MD'
# How it works

The first three questions:

1. Is the fix unknown?
2. Is there no test that proves it?
3. Does it change over 40 lines?

With at most one yes and 40 lines or fewer, the boss does the job itself.
Anything touching auth, secrets or security goes to a worker.
A stored-format change built directly has a reviewer check it.
MD
cat > CHANGELOG.md <<'MD'
# Changelog

## Unreleased

### Changed

- A stored-format change built directly always has it reviewed.
- The bench counts only `Agent` calls.
- Route memory reads a kind name as it stands.
MD
git add -A
git commit -q -m "promise a review for a stored-format change built directly"
