#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'EOF_1'
{
  "name": "cover",
  "version": "1.0.0",
  "type": "module",
  "imports": {
    "#git": "./scripts/lib/git.mjs"
  },
  "scripts": {
    "test": "node --test"
  }
}
EOF_1
mkdir -p scripts
cat > scripts/cover.mjs <<'EOF_2'
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';

const TASK_HEADING = /^### Task /;
const SECTION_HEADING = /^#{1,3} /;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;
const FILES_FIELD = /\bFiles:([^|]*)/;
const BACKTICKED = /`([^`]+)`/g;

function parseTasks(planText) {
  const tasks = [];
  for (const line of planText.replaceAll('\r\n', '\n').split('\n')) {
    if (SECTION_HEADING.test(line)) tasks.push(TASK_HEADING.test(line) ? { paths: [] } : undefined);
    const task = tasks.at(-1);
    if (!task) continue;
    const files = FILES_FIELD.exec(line);
    if (files) task.paths.push(...[...files[1].matchAll(BACKTICKED)].map((match) => match[1]));
  }
  return tasks.filter(Boolean);
}

const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: MAX_BUFFER_BYTES }).split('\0').filter(Boolean);

function changedFiles(base) {
  const changed = [...git('diff', '--name-only', '-z', base), ...git('ls-files', '-z', '--others', '--exclude-standard')];
  return [...new Set(changed)].filter((file) => !file.endsWith('.md'));
}

const isCovered = (file, paths) => paths.some((path) => (path.endsWith('/') ? file.startsWith(path) : file === path));

const USAGE = 'usage: bossy cover <plan> --base <ref>';
const { values, positionals } = parseArgs({ options: { base: { type: 'string' } }, allowPositionals: true });
if (positionals.length !== 1 || !values.base || values.base.startsWith('-')) {
  console.error(USAGE);
  process.exit(2);
}

const paths = parseTasks(readFileSync(positionals[0], 'utf8')).flatMap((task) => task.paths);
const uncovered = changedFiles(values.base).filter((file) => !isCovered(file, paths));
if (uncovered.length > 0) {
  for (const file of uncovered) console.log(`NO RULE ${file}`);
  process.exitCode = 1;
} else {
  console.log(`OK every changed file is in a task's Files: (${paths.length} paths)`);
}
EOF_2
mkdir -p scripts/lib
cat > scripts/lib/git.mjs <<'EOF_3'
import { execFileSync, spawnSync } from 'node:child_process';

const MAX_BUFFER = 256 * 1024 * 1024;

export function gitResult(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
}

export function gitText(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
EOF_3
mkdir -p tests
cat > tests/cover.test.mjs <<'EOF_4'
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const COVER = path.resolve('scripts/cover.mjs');

function repoWith(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cover-'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Jane Doe');
  git('config', 'user.email', 'user@example.com');
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(root, file), text);
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return root;
}

test('a changed file outside every task is named', () => {
  const root = repoWith({ 'a.js': 'a\n', 'b.js': 'b\n' });
  fs.writeFileSync(path.join(root, 'plan.md'), '### Task 1: a\nFiles: `a.js`\n');
  fs.writeFileSync(path.join(root, 'a.js'), 'a2\n');
  fs.writeFileSync(path.join(root, 'b.js'), 'b2\n');
  const run = spawnSync(process.execPath, [COVER, 'plan.md', '--base', 'HEAD'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.equal(run.stdout, 'NO RULE b.js\n');
});
EOF_4
git add -A
git commit -q -m 'base'
git apply <<'EOF_PATCH'
diff --git a/scripts/cover.mjs b/scripts/cover.mjs
index e575868..a92d72c 100644
--- a/scripts/cover.mjs
+++ b/scripts/cover.mjs
@@ -1,11 +1,10 @@
-import { execFileSync } from 'node:child_process';
 import { readFileSync } from 'node:fs';
 import process from 'node:process';
 import { parseArgs } from 'node:util';
+import { gitRecords, gitText } from '#git';
 
 const TASK_HEADING = /^### Task /;
 const SECTION_HEADING = /^#{1,3} /;
-const MAX_BUFFER_BYTES = 64 * 1024 * 1024;
 const FILES_FIELD = /\bFiles:([^|]*)/;
 const BACKTICKED = /`([^`]+)`/g;
 
@@ -21,11 +20,9 @@ function parseTasks(planText) {
   return tasks.filter(Boolean);
 }
 
-const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
-const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: MAX_BUFFER_BYTES }).split('\0').filter(Boolean);
-
 function changedFiles(base) {
-  const changed = [...git('diff', '--name-only', '-z', base), ...git('ls-files', '-z', '--others', '--exclude-standard')];
+  const root = gitText('.', ['rev-parse', '--show-toplevel']);
+  const changed = [...gitRecords(root, ['diff', '--name-only', '-z', base]), ...gitRecords(root, ['ls-files', '-z', '--others', '--exclude-standard'])];
   return [...new Set(changed)].filter((file) => !file.endsWith('.md'));
 }
 
diff --git a/scripts/lib/git.mjs b/scripts/lib/git.mjs
index 561ecec..14cf1a7 100644
--- a/scripts/lib/git.mjs
+++ b/scripts/lib/git.mjs
@@ -1,11 +1,14 @@
 import { execFileSync, spawnSync } from 'node:child_process';
 
-const MAX_BUFFER = 256 * 1024 * 1024;
+export const MAX_BUFFER = 256 * 1024 * 1024;
 
 export function gitResult(root, args) {
   return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
 }
 
-export function gitText(root, args) {
-  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
+function gitOutput(root, args) {
+  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] });
 }
+
+export const gitText = (root, args) => gitOutput(root, args).trim();
+export const gitRecords = (root, args) => gitText(root, args).split('\0').filter(Boolean);
diff --git a/tests/cover.test.mjs b/tests/cover.test.mjs
index ca13a6a..56adfe1 100644
--- a/tests/cover.test.mjs
+++ b/tests/cover.test.mjs
@@ -28,3 +28,11 @@ test('a changed file outside every task is named', () => {
   assert.equal(run.status, 1);
   assert.equal(run.stdout, 'NO RULE b.js\n');
 });
+
+test('a file in a task is covered', () => {
+  const root = repoWith({ 'a.js': 'a\n' });
+  fs.writeFileSync(path.join(root, 'plan.md'), '### Task 1: a\nFiles: `a.js`\n');
+  fs.writeFileSync(path.join(root, 'a.js'), 'a2\n');
+  const run = spawnSync(process.execPath, [COVER, 'plan.md', '--base', 'HEAD'], { cwd: root, encoding: 'utf8' });
+  assert.equal(run.status, 0);
+});
EOF_PATCH
git add -A
git commit -q -m 'refactor(cover): read git records through the shared git helper'
