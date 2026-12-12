import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/session-context.mjs');
const MAP_LIMIT = 2000;
const RECALL_LIMIT = 1000;

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore' });

function writeFiles(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
}

function commitAll(dir, message = 'work') {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
}

function codeFiles(count, dir = 'src') {
  return Object.fromEntries(Array.from({ length: count }, (_, i) => [dir + '/file' + i + '.mjs', 'export function fn' + i + '() {}\n']));
}

function makeRepo(files = {}) {
  const dir = tempDir('session-context-repo-');
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Jane Doe');
  git(dir, 'config', 'user.email', 'user@example.com');
  writeFiles(dir, { 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }), ...codeFiles(10), ...files });
  commitAll(dir, 'init');
  return dir;
}

function runHook(cwd, { source = 'startup', env = {}, transcriptPath, tmp = tempDir('session-context-tmp-') } = {}) {
  const input = JSON.stringify({ session_id: 's1', cwd, transcript_path: transcriptPath, hook_event_name: 'SessionStart', source });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, BOSSY_REPO_MAP: '', TMPDIR: tmp, TMP: tmp, TEMP: tmp, ...env } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return { ...result, tmp, context: result.stdout ? JSON.parse(result.stdout).hookSpecificOutput?.additionalContext ?? '' : '' };
}

function contextOf(result) {
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(output.hookEventName, 'SessionStart');
  return output.additionalContext;
}

function writeTranscript(calls) {
  const file = path.join(tempDir('session-context-log-'), 'transcript.jsonl');
  const entries = calls.flatMap(({ command, isError = false }, i) => [
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't' + i, name: 'Bash', input: { command } }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't' + i, is_error: isError, content: 'out' }] } }
  ]);
  fs.writeFileSync(file, entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
  return file;
}

test('startup lists exported symbols by file and the test command', () => {
  const repo = makeRepo({ 'lib/math.ts': 'export function add() {}\nexport const PI = 3;\nexport class Vector {}\nfunction hidden() {}\n', 'app/main.py': 'def run():\n    pass\nclass App:\n    pass\n' });
  const context = contextOf(runHook(repo));
  assert.match(context, /^lib\/math\.ts: add, PI, Vector$/m);
  assert.match(context, /^app\/main\.py: run, App$/m);
  assert.match(context, /^src\/file3\.mjs: fn3$/m);
  assert.doesNotMatch(context, /hidden/);
  assert.match(context, /^Test command: npm test$/m);
});

test('shared source directories come before other files', () => {
  const repo = makeRepo({ 'aaa/first.mjs': 'export const early = 1;\n', 'lib/shared.mjs': 'export const shared = 1;\n' });
  const context = contextOf(runHook(repo));
  assert.ok(context.indexOf('lib/shared.mjs') < context.indexOf('aaa/first.mjs'), context);
});

test('tests, vendored and built files are left out of the map', () => {
  const repo = makeRepo({ 'tests/a.test.mjs': 'export const inTest = 1;\n', 'src/b.spec.ts': 'export const inSpec = 1;\n', 'dist/out.js': 'export const built = 1;\n', 'vendor/x.js': 'export const vendored = 1;\n' });
  assert.doesNotMatch(contextOf(runHook(repo)), /inTest|inSpec|built|vendored/);
});

test('the map stays within 2,000 characters, ends on a whole line and keeps the test command', () => {
  const many = Object.fromEntries(Array.from({ length: 200 }, (_, i) => ['lib/module' + i + '.mjs', 'export function longExportedName' + i + 'Alpha() {}\nexport function longExportedName' + i + 'Beta() {}\n']));
  const context = contextOf(runHook(makeRepo(many)));
  assert.ok(context.length <= MAP_LIMIT, String(context.length));
  assert.match(context, /\nTest command: npm test$/);
  for (const line of context.split('\n').filter((entry) => entry.startsWith('lib/'))) assert.match(line, /^lib\/module\d+\.mjs: longExportedName\d+Alpha, longExportedName\d+Beta$/);
});

test('the map comes from HEAD, so it is byte-identical across sessions and ignores uncommitted edits', () => {
  const repo = makeRepo();
  const first = contextOf(runHook(repo));
  writeFiles(repo, { 'src/file0.mjs': 'export function changed() {}\n', 'src/new.mjs': 'export const fresh = 1;\n' });
  const second = contextOf(runHook(path.join(repo, 'src')));
  assert.equal(second, first);
  commitAll(repo);
  assert.match(contextOf(runHook(repo)), /^src\/file0\.mjs: changed$/m);
});

test('the startup map is cached by repository and HEAD under the temp directory', () => {
  const repo = makeRepo();
  const first = runHook(repo);
  const cacheDir = path.join(first.tmp, 'bossy');
  const cached = fs.readdirSync(cacheDir);
  assert.equal(cached.length, 1);
  assert.equal(fs.statSync(cacheDir).mode & 0o777, 0o700);
  assert.equal(fs.readFileSync(path.join(cacheDir, cached[0]), 'utf8'), contextOf(first));
  fs.writeFileSync(path.join(cacheDir, cached[0]), 'cached map');
  assert.equal(contextOf(runHook(repo, { tmp: first.tmp })), 'cached map');
});

test('clear prints the same map as startup', () => {
  const repo = makeRepo();
  assert.equal(contextOf(runHook(repo, { source: 'clear' })), contextOf(runHook(repo)));
});

test('a repository with fewer than 10 code files, a folder outside git and BOSSY_REPO_MAP=0 print nothing', () => {
  const tiny = tempDir('session-context-tiny-');
  git(tiny, 'init', '-q');
  git(tiny, 'config', 'user.name', 'Jane Doe');
  git(tiny, 'config', 'user.email', 'user@example.com');
  writeFiles(tiny, { 'package.json': '{}', ...codeFiles(9) });
  commitAll(tiny);
  assert.equal(runHook(tiny).stdout, '');
  const plain = tempDir('session-context-plain-');
  writeFiles(plain, codeFiles(20));
  assert.equal(runHook(plain).stdout, '');
  assert.equal(runHook(makeRepo(), { env: { BOSSY_REPO_MAP: '0' } }).stdout, '');
});

test('resume prints nothing', () => {
  assert.equal(runHook(makeRepo(), { source: 'resume' }).stdout, '');
});

test('symlinks and file names with shell syntax are read safely', () => {
  const outside = tempDir('session-context-outside-');
  fs.writeFileSync(path.join(outside, 'secret.mjs'), 'export const secretToken = 1;\n');
  const repo = makeRepo({ 'lib/$(touch pwned).mjs': 'export const odd = 1;\n' });
  fs.symlinkSync(path.join(outside, 'secret.mjs'), path.join(repo, 'lib/link.mjs'));
  commitAll(repo);
  const context = contextOf(runHook(repo));
  assert.doesNotMatch(context, /secretToken|link\.mjs/);
  assert.match(context, /^lib\/\$\(touch pwned\)\.mjs: odd$/m);
  assert.equal(fs.existsSync(path.join(repo, 'pwned')), false);
});

test('a blob missing from the object store leaves the other files in the map', () => {
  const repo = makeRepo({ 'lib/gone.mjs': 'export const goneSymbol = 1;\n' });
  const sha = execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD:lib/gone.mjs'], { encoding: 'utf8' }).trim();
  fs.rmSync(path.join(repo, '.git/objects', sha.slice(0, 2), sha.slice(2)));
  const context = contextOf(runHook(repo));
  assert.doesNotMatch(context, /goneSymbol/);
  assert.match(context, /^src\/file9\.mjs: fn9$/m);
});

test('the test command follows the lockfile and the project type', () => {
  assert.match(contextOf(runHook(makeRepo({ 'pnpm-lock.yaml': '' }))), /^Test command: pnpm test$/m);
  const goRepo = makeRepo({ 'go.mod': 'module example.com/app\n' });
  fs.rmSync(path.join(goRepo, 'package.json'));
  commitAll(goRepo);
  assert.match(contextOf(runHook(goRepo)), /^Test command: go test \.\/\.\.\.$/m);
});

test('compact adds the uncommitted diff stat and the last proof result', () => {
  const repo = makeRepo();
  writeFiles(repo, { 'src/file1.mjs': 'export function fn1() { return 2; }\n' });
  const transcriptPath = writeTranscript([{ command: 'npm test' }, { command: 'git status' }, { command: 'npm test', isError: true }]);
  const context = contextOf(runHook(repo, { source: 'compact', transcriptPath }));
  const [map, recall] = context.split('\n\nAfter compaction:\n');
  assert.equal(map, contextOf(runHook(repo)));
  assert.ok(recall.length <= RECALL_LIMIT, String(recall.length));
  assert.match(recall, /src\/file1\.mjs \| 2 \+-/);
  assert.match(recall, /^Uncommitted changes:$/m);
  assert.match(recall, /^Last proof: npm test failed\.$/m);
});

test('compact reports a passing proof, or none, and keeps the recall within 1,000 characters', () => {
  const big = Object.fromEntries(Array.from({ length: 120 }, (_, i) => ['src/extra' + i + '.mjs', 'export const v' + i + ' = 1;\n']));
  const repo = makeRepo(big);
  writeFiles(repo, Object.fromEntries(Object.keys(big).map((name) => [name, 'export const changed = 2;\n'])));
  const passed = contextOf(runHook(repo, { source: 'compact', transcriptPath: writeTranscript([{ command: 'npm test', isError: true }, { command: 'CI=1 npm test' }]) }));
  const recall = passed.split('\n\nAfter compaction:\n')[1];
  assert.ok(recall.length <= RECALL_LIMIT, String(recall.length));
  assert.match(recall, /^Last proof: CI=1 npm test passed\.$/m);
  const none = contextOf(runHook(repo, { source: 'compact', transcriptPath: writeTranscript([{ command: 'ls' }]) }));
  assert.match(none, /^Last proof: none\.$/m);
});

test('compact in a tiny repository still recalls the session', () => {
  const tiny = tempDir('session-context-tiny-');
  git(tiny, 'init', '-q');
  git(tiny, 'config', 'user.name', 'Jane Doe');
  git(tiny, 'config', 'user.email', 'user@example.com');
  writeFiles(tiny, { 'app.js': 'export const a = 1;\n' });
  commitAll(tiny);
  writeFiles(tiny, { 'app.js': 'export const a = 2;\n' });
  const context = contextOf(runHook(tiny, { source: 'compact', transcriptPath: writeTranscript([]) }));
  assert.match(context, /^After compaction:\n/);
  assert.match(context, /app\.js \| 2 \+-/);
});

test('broken input prints nothing and exits 0', () => {
  for (const input of ['', 'not json', '[]', '{"source":"startup"}']) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
  }
});

function writeFinding(dir, finding) {
  const file = path.join(dir, 'audit-finding.json');
  fs.writeFileSync(file, typeof finding === 'string' ? finding : JSON.stringify(finding));
  return file;
}

const freshFinding = () => ({ kind: 'effort-env', message: 'bossy audit: unset CLAUDE_CODE_EFFORT_LEVEL.', created: Date.now(), isShown: false });

test('a fresh unread audit finding shows once as a systemMessage and leaves the repo map unchanged', () => {
  const repo = makeRepo();
  const findingPath = writeFinding(tempDir('session-context-finding-'), freshFinding());
  const env = { BOSSY_FINDING_PATH: findingPath, BOSSY_AUDIT: '' };
  const plain = contextOf(runHook(repo, { env: { BOSSY_FINDING_PATH: path.join(tempDir('session-context-none-'), 'none.json') } }));
  const first = JSON.parse(runHook(repo, { env }).stdout);
  assert.equal(first.systemMessage, 'bossy audit: unset CLAUDE_CODE_EFFORT_LEVEL.');
  assert.equal(first.hookSpecificOutput.additionalContext, plain);
  assert.equal(JSON.parse(fs.readFileSync(findingPath, 'utf8')).isShown, true);
  const second = JSON.parse(runHook(repo, { env }).stdout);
  assert.equal(second.systemMessage, undefined);
  assert.equal(second.hookSpecificOutput.additionalContext, plain);
});

test('a finding that cannot be marked shown is not shown and the repo map still comes', () => {
  const repo = makeRepo();
  const dir = tempDir('session-context-finding-');
  const findingPath = writeFinding(dir, freshFinding());
  fs.chmodSync(dir, 0o500);
  let output;
  try {
    output = JSON.parse(runHook(repo, { env: { BOSSY_FINDING_PATH: findingPath, BOSSY_AUDIT: '' } }).stdout);
  } finally {
    fs.chmodSync(dir, 0o700);
  }
  assert.equal(output.systemMessage, undefined);
  assert.ok(output.hookSpecificOutput.additionalContext.length > 0);
});

test('outside git the finding still shows, without additionalContext', () => {
  const findingPath = writeFinding(tempDir('session-context-finding-'), freshFinding());
  const output = JSON.parse(runHook(tempDir('session-context-plain-'), { env: { BOSSY_FINDING_PATH: findingPath, BOSSY_AUDIT: '' } }).stdout);
  assert.deepEqual(Object.keys(output), ['systemMessage']);
});

test('BOSSY_AUDIT=0, a stale finding and a corrupt finding show nothing', () => {
  const plain = tempDir('session-context-plain-');
  const off = writeFinding(tempDir('session-context-finding-'), freshFinding());
  assert.equal(runHook(plain, { env: { BOSSY_FINDING_PATH: off, BOSSY_AUDIT: '0' } }).stdout, '');
  assert.equal(JSON.parse(fs.readFileSync(off, 'utf8')).isShown, false);
  const stale = writeFinding(tempDir('session-context-finding-'), { ...freshFinding(), created: Date.now() - 8 * 24 * 3600 * 1000 });
  assert.equal(runHook(plain, { env: { BOSSY_FINDING_PATH: stale, BOSSY_AUDIT: '' } }).stdout, '');
  const corrupt = writeFinding(tempDir('session-context-finding-'), '{nope');
  assert.equal(runHook(plain, { env: { BOSSY_FINDING_PATH: corrupt, BOSSY_AUDIT: '' } }).stdout, '');
});
