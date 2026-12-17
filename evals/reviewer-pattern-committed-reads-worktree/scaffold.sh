#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
cat > package.json <<'EOF_1'
{
  "name": "scope",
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
cat > scripts/diff-scope.mjs <<'EOF_2'
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { gitResult } from '#git';
import { scopeOf, textOf } from './lib/diff-scope.mjs';

const USAGE = 'usage: bossy diff-scope [--base <ref>] [--json] [--out <file>]';

function fail(message) {
  console.error(`diff-scope: ${message}. ${USAGE}`);
  process.exit(2);
}

let values;
try {
  ({ values } = parseArgs({ options: { base: { type: 'string', default: 'HEAD' }, json: { type: 'boolean', default: false }, out: { type: 'string' } } }));
} catch (error) {
  fail(error.message.split('\n')[0].replace(/\.$/, ''));
}

const top = gitResult(process.cwd(), ['rev-parse', '--show-toplevel']);
if (top.status !== 0) fail('not inside a git repository, so run it from one');
const root = top.stdout.trim();

const known = !values.base.startsWith('-') && gitResult(root, ['rev-parse', '--verify', '--quiet', `${values.base}^{commit}`]).status === 0;
if (!known) fail(`unknown ref '${values.base}', so pass an existing commit with --base <ref>`);

const scope = scopeOf(root, values.base);
if (values.out !== undefined) {
  fs.mkdirSync(path.dirname(values.out), { recursive: true });
  fs.writeFileSync(values.out, `${JSON.stringify(scope, null, 2)}\n`);
}
process.stdout.write(values.json ? `${JSON.stringify(scope, null, 2)}\n` : textOf(scope));
EOF_2
mkdir -p scripts/lib
cat > scripts/lib/diff-scope.mjs <<'EOF_3'
import { readCheckout } from './diff-scope/checkout.mjs';
import { relatedFiles } from './diff-scope/references.mjs';

export function scopeOf(root, base) {
  const checkout = readCheckout(root, base);
  const related = relatedFiles(checkout);
  return {
    base,
    files: checkout.files.map(({ path: file, status, category, added, deleted }) => ({ path: file, status, category, added, deleted })),
    callers: related.callers,
    tests: related.tests,
    warnings: checkout.warnings
  };
}

export function textOf(scope) {
  return [
    `base ${scope.base}: ${scope.files.length} files`,
    `tests: ${scope.tests.length > 0 ? scope.tests.join(' ') : 'none'}`,
    `callers: ${scope.callers.length > 0 ? scope.callers.join(' ') : 'none'}`,
    ...scope.warnings.map((warning) => `warning: ${warning}`),
    ''
  ].join('\n');
}
EOF_3
mkdir -p scripts/lib/diff-scope
cat > scripts/lib/diff-scope/checkout.mjs <<'EOF_4'
import fs from 'node:fs';
import path from 'node:path';
import { gitRecords } from '#git';
import { categoryOf } from './file-classes.mjs';

const MAX_TEXT_BYTES = 1024 * 1024;

function readText(file) {
  try {
    return fs.statSync(file).size > MAX_TEXT_BYTES ? '' : fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function cachedReader(root) {
  const texts = new Map();
  return (file) => {
    if (!texts.has(file)) texts.set(file, readText(path.join(root, file)));
    return texts.get(file);
  };
}

function countLines(file) {
  try {
    if (!fs.lstatSync(file).isFile()) return 0;
    const text = fs.readFileSync(file, 'utf8');
    return text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  } catch {
    return 0;
  }
}

function diffFiles(root, base) {
  const statuses = gitRecords(root, ['diff', '--no-ext-diff', '-z', '--name-status', base, '--']);
  const numstat = gitRecords(root, ['diff', '--no-ext-diff', '-z', '--numstat', base, '--']);
  const counts = new Map(numstat.map((record) => {
    const [added, deleted, name] = record.split('\t');
    return [name, { added: Number(added) || 0, deleted: Number(deleted) || 0 }];
  }));
  const files = [];
  for (let index = 0; index < statuses.length; index += 2) {
    const file = statuses[index + 1];
    files.push({ path: file, status: ['A', 'D'].includes(statuses[index][0]) ? statuses[index][0] : 'M', ...(counts.get(file) ?? { added: 0, deleted: 0 }) });
  }
  return files;
}

function manifestOf(listing, textOf) {
  if (!listing.has('package.json')) return { manifest: {}, warnings: [] };
  try {
    return { manifest: JSON.parse(textOf('package.json')), warnings: [] };
  } catch {
    return { manifest: {}, warnings: ['invalid package.json: package.json'] };
  }
}

export function readCheckout(root, base) {
  const listed = gitRecords(root, ['ls-files', '-z', '-t', '--cached', '--others', '--exclude-standard']).map((record) => ({ tag: record[0], file: record.slice(2) }));
  const untracked = listed.filter(({ tag }) => tag === '?').map(({ file }) => ({ path: file, status: 'A', added: countLines(path.join(root, file)), deleted: 0 }));
  const files = [...diffFiles(root, base), ...untracked]
    .map((file) => ({ ...file, category: categoryOf(file.path) }))
    .sort((left, right) => left.path.localeCompare(right.path));
  const listing = new Set(listed.map(({ file }) => file));
  const textOf = cachedReader(root);
  return { root, files, listing, textOf, ...manifestOf(listing, textOf) };
}
EOF_4
mkdir -p scripts/lib/diff-scope
cat > scripts/lib/diff-scope/file-classes.mjs <<'EOF_5'
const TEST_NAME = /\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(?:^|\/)__tests__\//;
const DOCS = /\.(?:mdx?|txt|rst|adoc)$|(?:^|\/)docs\//;

export const categoryOf = (file) => (DOCS.test(file) ? 'docs' : TEST_NAME.test(file) ? 'test' : 'logic');
export const isTestName = (file) => TEST_NAME.test(file);
EOF_5
mkdir -p scripts/lib/diff-scope
cat > scripts/lib/diff-scope/references.mjs <<'EOF_6'
import fs from 'node:fs';
import path from 'node:path';
import { gitResult } from '#git';
import { categoryOf, isTestName } from './file-classes.mjs';

const KNOWN_EXTENSION = /\.(?:[cm]?[jt]sx?|json)$/;
const QUOTED = /(["'`])([^"'`\\\n]{1,200})\1/g;
const RELATIVE_SPECIFIER = /^\.\.?(?:\/|$)/;
const unique = (items) => [...new Set(items)];
const moduleId = (target) => target.replace(KNOWN_EXTENSION, '').replace(/\/$/, '').replace(/(?:^|\/)index$/, '').replace(/^\.$/, '');
const testStem = (file) => path.posix.parse(file).name.replace(/\.(?:test|spec|e2e)$/, '');

function referenceOf(specifier, from, imports) {
  if (typeof imports[specifier] === 'string') return { raw: specifier, isRelative: true, id: moduleId(path.posix.normalize(imports[specifier])) };
  const isRelative = RELATIVE_SPECIFIER.test(specifier);
  return { raw: specifier, isRelative, id: moduleId(isRelative ? path.posix.join(path.posix.dirname(from), specifier) : specifier) };
}

function isReferenceTo(reference, entry) {
  if (reference.isRelative) return reference.id === entry.id;
  return reference.id !== '' && (reference.id === entry.id || reference.raw === entry.base);
}

export function referencedEntries(checkout, file, entries) {
  const imports = checkout.manifest.imports ?? {};
  const references = [...checkout.textOf(file).matchAll(QUOTED)].map((match) => referenceOf(match[2], file, imports));
  return entries.filter((entry) => references.some((reference) => isReferenceTo(reference, entry)));
}

function entryOf(file) {
  const base = path.posix.basename(file.path);
  return { ...file, base, id: moduleId(file.path), stem: path.posix.parse(base).name };
}

function searchHits(checkout, entries) {
  const patterns = unique(entries.map((entry) => entry.stem).filter(Boolean));
  if (entries.length === 0 || patterns.length === 0) return [];
  const result = gitResult(checkout.root, ['grep', '-I', '-l', '-z', '--untracked', '--exclude-standard', '-F', ...patterns.flatMap((pattern) => ['-e', pattern]), '--']);
  return result.status === 0 ? result.stdout.split('\0').filter(Boolean) : [];
}

function testsNamedAfter(checkout, entries) {
  const stems = new Set(entries.filter((entry) => entry.category !== 'test').map((entry) => entry.stem));
  return [...checkout.listing].filter((file) => isTestName(file) && stems.has(testStem(file)) && fs.existsSync(path.join(checkout.root, file)));
}

export function relatedFiles(checkout) {
  const entries = checkout.files.filter((file) => file.category !== 'docs').map(entryOf);
  const changed = new Set(checkout.files.map((file) => file.path));
  const hits = searchHits(checkout, entries);
  const importers = hits.filter((file) => categoryOf(file) !== 'docs' && referencedEntries(checkout, file, entries).length > 0);
  const callers = importers.filter((file) => !isTestName(file) && !changed.has(file)).sort();
  const changedTests = entries.filter((entry) => entry.category === 'test' && entry.status !== 'D').map((entry) => entry.path);
  const tests = unique([...changedTests, ...importers.filter(isTestName), ...testsNamedAfter(checkout, entries)]).sort();
  return { tests, callers };
}
EOF_6
mkdir -p scripts/lib
cat > scripts/lib/git.mjs <<'EOF_7'
import { execFileSync, spawnSync } from 'node:child_process';

const MAX_BUFFER = 256 * 1024 * 1024;

export function gitResult(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
}

export const gitRecords = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] }).split('\0').filter(Boolean);
EOF_7
mkdir -p tests
cat > tests/diff-scope.test.mjs <<'EOF_8'
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const CLI = path.resolve('scripts/diff-scope.mjs');
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });

function writeFiles(root, files) {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
}

function repoWith(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'Jane Doe');
  git(root, 'config', 'user.email', 'user@example.com');
  writeFiles(root, files);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

const scope = (root, ...args) => JSON.parse(execFileSync(process.execPath, [CLI, '--json', ...args], { cwd: root, encoding: 'utf8' }));

test('a changed module names its caller and its test', () => {
  const root = repoWith({ 'src/util.js': 'export const a = 1;\n', 'src/app.js': "import { a } from './util.js';\n", 'tests/util.test.js': 'x\n' });
  writeFiles(root, { 'src/util.js': 'export const a = 2;\n' });
  const result = scope(root);
  assert.deepEqual(result.callers, ['src/app.js']);
  assert.deepEqual(result.tests, ['tests/util.test.js']);
});
EOF_8
git add -A
git commit -q -m 'base'
git apply <<'EOF_PATCH'
diff --git a/scripts/diff-scope.mjs b/scripts/diff-scope.mjs
index 1f80f3e..3ed6705 100644
--- a/scripts/diff-scope.mjs
+++ b/scripts/diff-scope.mjs
@@ -5,7 +5,7 @@ import { parseArgs } from 'node:util';
 import { gitResult } from '#git';
 import { scopeOf, textOf } from './lib/diff-scope.mjs';
 
-const USAGE = 'usage: bossy diff-scope [--base <ref>] [--json] [--out <file>]';
+const USAGE = 'usage: bossy diff-scope [--base <ref>] [--committed] [--json] [--out <file>]';
 
 function fail(message) {
   console.error(`diff-scope: ${message}. ${USAGE}`);
@@ -14,7 +14,7 @@ function fail(message) {
 
 let values;
 try {
-  ({ values } = parseArgs({ options: { base: { type: 'string', default: 'HEAD' }, json: { type: 'boolean', default: false }, out: { type: 'string' } } }));
+  ({ values } = parseArgs({ options: { base: { type: 'string', default: 'HEAD' }, committed: { type: 'boolean', default: false }, json: { type: 'boolean', default: false }, out: { type: 'string' } } }));
 } catch (error) {
   fail(error.message.split('\n')[0].replace(/\.$/, ''));
 }
@@ -26,7 +26,7 @@ const root = top.stdout.trim();
 const known = !values.base.startsWith('-') && gitResult(root, ['rev-parse', '--verify', '--quiet', `${values.base}^{commit}`]).status === 0;
 if (!known) fail(`unknown ref '${values.base}', so pass an existing commit with --base <ref>`);
 
-const scope = scopeOf(root, values.base);
+const scope = scopeOf(root, values.committed ? `${values.base}..HEAD` : values.base, values.committed);
 if (values.out !== undefined) {
   fs.mkdirSync(path.dirname(values.out), { recursive: true });
   fs.writeFileSync(values.out, `${JSON.stringify(scope, null, 2)}\n`);
diff --git a/scripts/lib/diff-scope.mjs b/scripts/lib/diff-scope.mjs
index 58001f6..3777656 100644
--- a/scripts/lib/diff-scope.mjs
+++ b/scripts/lib/diff-scope.mjs
@@ -1,8 +1,8 @@
 import { readCheckout } from './diff-scope/checkout.mjs';
 import { relatedFiles } from './diff-scope/references.mjs';
 
-export function scopeOf(root, base) {
-  const checkout = readCheckout(root, base);
+export function scopeOf(root, base, isCommittedOnly) {
+  const checkout = readCheckout(root, base, isCommittedOnly);
   const related = relatedFiles(checkout);
   return {
     base,
diff --git a/scripts/lib/diff-scope/checkout.mjs b/scripts/lib/diff-scope/checkout.mjs
index 5f4ee0b..679d749 100644
--- a/scripts/lib/diff-scope/checkout.mjs
+++ b/scripts/lib/diff-scope/checkout.mjs
@@ -5,9 +5,9 @@ import { categoryOf } from './file-classes.mjs';
 
 const MAX_TEXT_BYTES = 1024 * 1024;
 
-function readText(file) {
+function readText(root, file) {
   try {
-    return fs.statSync(file).size > MAX_TEXT_BYTES ? '' : fs.readFileSync(file, 'utf8');
+    return fs.statSync(path.join(root, file)).size > MAX_TEXT_BYTES ? '' : fs.readFileSync(path.join(root, file), 'utf8');
   } catch {
     return '';
   }
@@ -16,7 +16,7 @@ function readText(file) {
 function cachedReader(root) {
   const texts = new Map();
   return (file) => {
-    if (!texts.has(file)) texts.set(file, readText(path.join(root, file)));
+    if (!texts.has(file)) texts.set(file, readText(root, file));
     return texts.get(file);
   };
 }
@@ -55,13 +55,20 @@ function manifestOf(listing, textOf) {
   }
 }
 
-export function readCheckout(root, base) {
+function leftOutWarnings(root, untracked) {
+  const files = [...gitRecords(root, ['diff', '--name-only', '-z', 'HEAD']), ...untracked.map((file) => file.path)];
+  return files.length === 0 ? [] : [`uncommitted, so left out: ${files.join(' ')}`];
+}
+
+export function readCheckout(root, base, isCommittedOnly) {
   const listed = gitRecords(root, ['ls-files', '-z', '-t', '--cached', '--others', '--exclude-standard']).map((record) => ({ tag: record[0], file: record.slice(2) }));
   const untracked = listed.filter(({ tag }) => tag === '?').map(({ file }) => ({ path: file, status: 'A', added: countLines(path.join(root, file)), deleted: 0 }));
-  const files = [...diffFiles(root, base), ...untracked]
+  const files = [...diffFiles(root, base), ...(isCommittedOnly ? [] : untracked)]
     .map((file) => ({ ...file, category: categoryOf(file.path) }))
     .sort((left, right) => left.path.localeCompare(right.path));
-  const listing = new Set(listed.map(({ file }) => file));
+  const listing = new Set(isCommittedOnly ? gitRecords(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD']) : listed.map(({ file }) => file));
   const textOf = cachedReader(root);
-  return { root, files, listing, textOf, ...manifestOf(listing, textOf) };
+  const { manifest, warnings } = manifestOf(listing, textOf);
+  const leftOut = isCommittedOnly ? leftOutWarnings(root, untracked) : [];
+  return { root, isCommittedOnly, files, listing, textOf, manifest, warnings: [...warnings, ...leftOut] };
 }
diff --git a/scripts/lib/diff-scope/references.mjs b/scripts/lib/diff-scope/references.mjs
index b0ec1f5..7cf4a0c 100644
--- a/scripts/lib/diff-scope/references.mjs
+++ b/scripts/lib/diff-scope/references.mjs
@@ -35,13 +35,13 @@ function entryOf(file) {
 function searchHits(checkout, entries) {
   const patterns = unique(entries.map((entry) => entry.stem).filter(Boolean));
   if (entries.length === 0 || patterns.length === 0) return [];
-  const result = gitResult(checkout.root, ['grep', '-I', '-l', '-z', '--untracked', '--exclude-standard', '-F', ...patterns.flatMap((pattern) => ['-e', pattern]), '--']);
-  return result.status === 0 ? result.stdout.split('\0').filter(Boolean) : [];
+  const result = gitResult(checkout.root, ['grep', '-I', '-l', '-z', ...(checkout.isCommittedOnly ? [] : ['--untracked', '--exclude-standard']), '-F', ...patterns.flatMap((pattern) => ['-e', pattern]), '--']);
+  return result.status === 0 ? result.stdout.split('\0').filter((file) => checkout.listing.has(file)) : [];
 }
 
 function testsNamedAfter(checkout, entries) {
   const stems = new Set(entries.filter((entry) => entry.category !== 'test').map((entry) => entry.stem));
-  return [...checkout.listing].filter((file) => isTestName(file) && stems.has(testStem(file)) && fs.existsSync(path.join(checkout.root, file)));
+  return [...checkout.listing].filter((file) => isTestName(file) && stems.has(testStem(file)) && fs.statSync(path.join(checkout.root, file), { throwIfNoEntry: false }) !== undefined);
 }
 
 export function relatedFiles(checkout) {
diff --git a/tests/diff-scope.test.mjs b/tests/diff-scope.test.mjs
index fb26cbb..2d666a4 100644
--- a/tests/diff-scope.test.mjs
+++ b/tests/diff-scope.test.mjs
@@ -35,3 +35,28 @@ test('a changed module names its caller and its test', () => {
   assert.deepEqual(result.callers, ['src/app.js']);
   assert.deepEqual(result.tests, ['tests/util.test.js']);
 });
+
+test('--committed counts only what was committed since the base and names what it leaves out', () => {
+  const root = repoWith({ 'src/auth/login.js': 'a\n', 'src/util.js': 'a\n' });
+  const base = git(root, 'rev-parse', 'HEAD').trim();
+  writeFiles(root, { 'src/util.js': 'b\n' });
+  git(root, 'commit', '-q', '-m', 'run', '--', 'src/util.js');
+  writeFiles(root, { 'src/auth/login.js': 'open work\n', 'src/draft.js': 'draft\n' });
+  const committed = scope(root, '--base', base, '--committed');
+  assert.equal(committed.base, `${base}..HEAD`);
+  assert.deepEqual(committed.files.map((file) => file.path), ['src/util.js']);
+  assert.deepEqual(committed.warnings, ['uncommitted, so left out: src/auth/login.js src/draft.js']);
+  assert.deepEqual(scope(root, '--base', base).files.map((file) => file.path), ['src/auth/login.js', 'src/draft.js', 'src/util.js']);
+});
+
+test('--committed names no test and no caller that is not committed', () => {
+  const root = repoWith({ 'src/util.js': 'export const a = 1;\n' });
+  const base = git(root, 'rev-parse', 'HEAD').trim();
+  writeFiles(root, { 'src/util.js': 'export const a = 2;\n' });
+  git(root, 'commit', '-q', '-m', 'run', '--', 'src/util.js');
+  writeFiles(root, { 'tests/open.test.js': "import '../src/util.js';\n", 'src/open.js': "import './util.js';\n" });
+  const committed = scope(root, '--base', base, '--committed');
+  assert.deepEqual(committed.tests, []);
+  assert.deepEqual(committed.callers, []);
+  assert.deepEqual(scope(root, '--base', base).tests, ['tests/open.test.js']);
+});
EOF_PATCH
git add -A
git commit -q -m 'feat: add --committed'
