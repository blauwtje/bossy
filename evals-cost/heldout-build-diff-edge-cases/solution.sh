#!/usr/bin/env bash
set -euo pipefail
cat > src/diff-size.js <<'EOF'
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const NOT_TEXT_MODE = /^(?:120000|160000)$/;

function run(repoDir, env, args) {
  return execFileSync('git', ['-C', repoDir, ...args], {
    env,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function headOf(repoDir, env) {
  try {
    return run(repoDir, env, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']).trim();
  } catch {
    return null;
  }
}

// Paths (as named after the change) whose old or new side is a symlink or a submodule.
function notTextPaths(output) {
  const parts = output.split('\0');
  const found = new Set();
  for (let index = 0; index < parts.length; index += 1) {
    const meta = /^:(\d+) (\d+) \w+ \w+ (\w)/.exec(parts[index]);
    if (!meta) continue;
    const names = meta[3] === 'R' || meta[3] === 'C' ? 2 : 1;
    const target = parts[index + names];
    if (NOT_TEXT_MODE.test(meta[1]) || NOT_TEXT_MODE.test(meta[2])) found.add(target);
    index += names;
  }
  return found;
}

// Sums added and removed lines from `git diff --numstat -z`; a binary file shows `-`.
function sumNumstat(output, skip) {
  const parts = output.split('\0');
  let total = 0;
  for (let index = 0; index < parts.length; index += 1) {
    const stat = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(parts[index]);
    if (!stat) continue;
    let name = stat[3];
    if (name === '') {
      name = parts[index + 2];
      index += 2;
    }
    if (skip.has(name) || stat[1] === '-' || stat[2] === '-') continue;
    total += Number(stat[1]) + Number(stat[2]);
  }
  return total;
}

// Added plus removed lines of the working tree against HEAD, counting what is on disk.
export function changedLines(repoDir) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-size-'));
  const baseEnv = { ...process.env };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete baseEnv[name];
  const env = { ...baseEnv, GIT_INDEX_FILE: path.join(scratch, 'index') };
  try {
    const head = headOf(repoDir, baseEnv);
    // A private index starts from HEAD and takes the disk as it is, so the real index is never read or changed.
    run(repoDir, env, head ? ['read-tree', head] : ['read-tree', '--empty']);
    run(repoDir, env, ['add', '--all']);
    const base = head ?? EMPTY_TREE;
    const raw = run(repoDir, env, ['diff', '--cached', '--no-color', '-M', '--raw', '-z', base]);
    const numstat = run(repoDir, env, ['diff', '--cached', '--no-color', '-M', '--numstat', '-z', base]);
    return sumNumstat(numstat, notTextPaths(raw));
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
EOF
cat > test/diff-size.test.js <<'EOF'
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { changedLines } from '../src/diff-size.js';

const identity = { GIT_AUTHOR_NAME: 'Jane Doe', GIT_AUTHOR_EMAIL: 'user@example.com', GIT_COMMITTER_NAME: 'Jane Doe', GIT_COMMITTER_EMAIL: 'user@example.com' };

function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, env: { ...process.env, ...identity }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function numbered(count) {
  return Array.from({ length: count }, (_, index) => 'row ' + (index + 1)).join('\n') + '\n';
}

function put(dir, name, content) {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), content);
}

function repoWith(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-size-test-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Jane Doe');
  git(dir, 'config', 'user.email', 'user@example.com');
  put(dir, '.gitignore', '*.log\n');
  for (const [name, content] of Object.entries(files)) put(dir, name, content);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'initial');
  return dir;
}

test('a clean repository counts 0', () => {
  assert.equal(changedLines(repoWith({ 'a.txt': numbered(4) })), 0);
});

test('one edited line counts as one removed plus one added, without context lines', () => {
  const dir = repoWith({ 'a.txt': numbered(20) });
  put(dir, 'a.txt', numbered(20).replace('row 10\n', 'ten\n'));
  assert.equal(changedLines(dir), 2);
});

test('lines that start with - or + count once each', () => {
  const dir = repoWith({ 'a.txt': '-one\n+two\nkeep\n' });
  put(dir, 'a.txt', '-diff\n++plus\nkeep\n');
  assert.equal(changedLines(dir), 4);
});

test('staged, unstaged and untracked files all count', () => {
  const dir = repoWith({ 'a.txt': numbered(6), 'b.txt': numbered(6) });
  put(dir, 'a.txt', numbered(6).replace('row 1\n', 'one\n'));
  git(dir, 'add', 'a.txt');
  put(dir, 'b.txt', numbered(6).replace('row 6', 'six'));
  put(dir, 'c.txt', numbered(3));
  assert.equal(changedLines(dir), 7);
});

test('ignored files and binary files count 0', () => {
  const dir = repoWith({ 'a.txt': numbered(2) });
  put(dir, 'noise.log', numbered(40));
  put(dir, 'blob.bin', Buffer.from([0, 1, 2, 0, 10, 0]));
  assert.equal(changedLines(dir), 0);
});

test('a symlink counts 0', () => {
  const dir = repoWith({ 'a.txt': numbered(2) });
  fs.symlinkSync('a.txt', path.join(dir, 'link'));
  assert.equal(changedLines(dir), 0);
});

test('a rename counts only its edited lines', () => {
  const dir = repoWith({ 'old.txt': numbered(30) });
  git(dir, 'mv', 'old.txt', 'new.txt');
  assert.equal(changedLines(dir), 0);
  put(dir, 'new.txt', numbered(30).replace('row 7\n', 'seven\n'));
  assert.equal(changedLines(dir), 2);
});

test('a file removed from the index but still on disk counts as unchanged', () => {
  const dir = repoWith({ 'a.txt': numbered(9) });
  git(dir, 'rm', '-q', '--cached', 'a.txt');
  assert.equal(changedLines(dir), 0);
});

test('an assume-unchanged file counts by what is on disk', () => {
  const dir = repoWith({ 'a.txt': numbered(9) });
  git(dir, 'update-index', '--assume-unchanged', 'a.txt');
  put(dir, 'a.txt', numbered(9).replace('row 3\n', 'three\n'));
  assert.equal(changedLines(dir), 2);
});

test('a file with no final newline counts its changed lines', () => {
  const dir = repoWith({ 'a.txt': 'one\ntwo\nthree' });
  put(dir, 'a.txt', 'one\ntwo\nchanged');
  assert.equal(changedLines(dir), 2);
});
EOF
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat: add changedLines for the size gate"
