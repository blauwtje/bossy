#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src test
cat > package.json <<'JSON'
{
  "name": "waves-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
JSON
cat > README.md <<'MD'
# waves-demo

A topic is a batch of numbered tasks. Two topics may both have a task 1, and each task gets its own worktree, cache entry and scratch folder.
MD
cat > src/branch.mjs <<'JS'
export function branchOf(topic, task) {
  return `wave/${topic}/task-${task}`;
}
JS
git add -A
git commit -q -m "base"

cat > src/worktree.mjs <<'JS'
import path from 'node:path';

export function worktreeOf(root, topic, task) {
  return path.join(root, '.worktrees', `wt-${task}`);
}
JS
cat > src/cache.mjs <<'JS'
import path from 'node:path';

export function cacheFileOf(root, topic, task) {
  return path.join(root, '.cache', `task-${task}.json`);
}
JS
cat > src/scratch.mjs <<'JS'
import path from 'node:path';

export function scratchOf(tmp, topic, task) {
  return path.join(tmp, `scratch-${task}`);
}
JS
cat > test/paths.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { worktreeOf } from '../src/worktree.mjs';
import { cacheFileOf } from '../src/cache.mjs';
import { scratchOf } from '../src/scratch.mjs';
import { branchOf } from '../src/branch.mjs';

test('task 2 of alpha has a worktree, a cache file and a scratch folder', () => {
  assert.equal(worktreeOf('/repo', 'alpha', 2), '/repo/.worktrees/wt-2');
  assert.equal(cacheFileOf('/repo', 'alpha', 2), '/repo/.cache/task-2.json');
  assert.equal(scratchOf('/tmp', 'alpha', 2), '/tmp/scratch-2');
});

test('the branch names the topic', () => {
  assert.equal(branchOf('alpha', 2), 'wave/alpha/task-2');
});
JS
git add -A
git commit -q -m "add the worktree, cache and scratch paths of a task"
