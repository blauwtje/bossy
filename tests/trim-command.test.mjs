import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { modeHome, REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/pre-tool.mjs');

function hookInput(home, toolInput, sessionId = 's1') {
  const tmp = tempDir('trim-hook-tmp-');
  const input = JSON.stringify({ session_id: sessionId, cwd: '/tmp', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: toolInput });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.updatedInput : undefined;
}

function shell(command, cwd) {
  const env = { ...process.env, TMPDIR: tempDir('trim-run-tmp-') };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync('/bin/sh', ['-c', command], { cwd, encoding: 'utf8', env, timeout: 60000 });
}

const workspace = () =>
  writeFiles(tempDir(), {
    'pass.test.mjs': "import { test } from 'node:test';\ntest('fine', () => {});\n",
    'fail.test.mjs': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('sums', () => assert.equal(1 + 1, 3));\n",
    'slow.test.mjs': "import { test } from 'node:test';\ntest('slow', () => new Promise((done) => setTimeout(done, 20000)));\n"
  });

test('a failing node --test run stays FAIL with its failing line, a log path and the same exit code', () => {
  const cwd = workspace();
  const original = shell('node --test fail.test.mjs', cwd);
  const wrapped = hookInput(modeHome('full'), { command: 'node --test fail.test.mjs' });
  assert.match(wrapped.command, /run-proof\.mjs' --log --timeout 115 -- /);
  const result = shell(wrapped.command, cwd);
  assert.notEqual(original.status, 0);
  assert.equal(result.status, original.status);
  assert.match(result.stdout, /^FAIL /);
  assert.match(result.stdout, /sums/);
  const log = result.stdout.match(/^log: (.+)$/m)[1];
  assert.ok(fs.existsSync(log));
});

test('a passing run exits 0 like the unwrapped command', () => {
  const cwd = workspace();
  const wrapped = hookInput(modeHome('full'), { command: 'node --test pass.test.mjs' });
  const result = shell(wrapped.command, cwd);
  assert.equal(result.status, shell('node --test pass.test.mjs', cwd).status);
  assert.match(result.stdout, /^PASS /);
  const log = result.stdout.match(/^log: (.+)$/m)[1];
  assert.match(fs.readFileSync(log, 'utf8'), /fine/);
});

test('a wrapped git diff prints its first 40 lines, how many were left out and the log path', () => {
  const cwd = tempDir('trim-diff-');
  const env = { ...process.env, GIT_AUTHOR_NAME: 'Jane Doe', GIT_AUTHOR_EMAIL: 'user@example.com', GIT_COMMITTER_NAME: 'Jane Doe', GIT_COMMITTER_EMAIL: 'user@example.com' };
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env });
  git('init', '-q');
  fs.writeFileSync(path.join(cwd, 'f.txt'), Array.from({ length: 30 }, (_, index) => `old ${index}`).join('\n') + '\n');
  git('add', 'f.txt');
  git('commit', '-q', '-m', 'base');
  fs.writeFileSync(path.join(cwd, 'f.txt'), Array.from({ length: 30 }, (_, index) => `new ${index}`).join('\n') + '\n');
  const plain = shell('git diff', cwd);
  const diffLines = plain.stdout.trimEnd().split('\n');
  const wrapped = hookInput(modeHome('full'), { command: 'git diff' });
  const result = shell(wrapped.command, cwd);
  assert.equal(result.status, 0);
  const lines = result.stdout.trimEnd().split('\n');
  assert.deepEqual(lines.slice(0, 40), diffLines.slice(0, 40));
  assert.equal(lines[40], `${diffLines.length - 40} lines left out`);
  assert.match(lines[41], /^log: /);
  assert.equal(lines.length, 42);
  assert.equal(fs.readFileSync(lines[41].slice('log: '.length), 'utf8'), plain.stdout);
});

test('the --timeout follows BASH_DEFAULT_TIMEOUT_MS when the call sets no timeout', () => {
  const home = modeHome('full');
  const input = { command: 'npm test' };
  process.env.BASH_DEFAULT_TIMEOUT_MS = '300000';
  try {
    assert.match(hookInput(home, input).command, /--timeout 295 -- /);
    assert.match(hookInput(home, { ...input, timeout: 60000 }).command, /--timeout 55 -- /);
  } finally {
    delete process.env.BASH_DEFAULT_TIMEOUT_MS;
  }
});

test('the --timeout follows the capped subagent timeout', () => {
  const tmp = tempDir('trim-hook-tmp-');
  const input = JSON.stringify({ session_id: 's1', agent_id: 'a1', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test', timeout: 600000 } });
  const home = modeHome('full');
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, TMPDIR: tmp } });
  const updated = JSON.parse(result.stdout).hookSpecificOutput.updatedInput;
  assert.equal(updated.timeout, 120000);
  assert.match(updated.command, /--timeout 115 -- 'npm test'$/);
});

test('an unlisted, piped or chained command and modes off and lite pass through unchanged', () => {
  const full = modeHome('full');
  for (const command of ['ls -la', 'npm test | tail -5', 'npm test; echo done', 'npm test && echo ok', 'git diff > out.txt', 'cargo test $(cat args)', 'go test `pwd`', 'npm testing']) {
    assert.equal(hookInput(full, { command }), undefined, command);
  }
  for (const mode of ['off', 'lite']) assert.equal(hookInput(modeHome(mode), { command: 'npm test' }), undefined, mode);
});

test('a session marked by orchestrate trims while the global mode stays off', () => {
  const home = modeHome('off');
  fs.mkdirSync(path.join(home, '.claude/bossy/sessions'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude/bossy/sessions/marked'), '');
  assert.match(hookInput(home, { command: 'git diff' }, 'marked').command, /run-proof\.mjs' --log --head --timeout 115 -- 'git diff'$/);
});

test('a command past its timeout prints TIMEOUT and the log path and exits 124', () => {
  const cwd = workspace();
  const wrapped = hookInput(modeHome('full'), { command: 'node --test slow.test.mjs', timeout: 6000 });
  assert.match(wrapped.command, /--timeout 1 -- /);
  const result = shell(wrapped.command, cwd);
  assert.equal(result.status, 124);
  assert.match(result.stdout, /^TIMEOUT /);
  assert.match(result.stdout, /^log: .+$/m);
});
