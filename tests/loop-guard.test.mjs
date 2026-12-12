import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/loop-guard.mjs');
const SESSION_HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/session-context.mjs');

function newSession() {
  const tmp = tempDir('loop-guard-tmp-');
  const transcript = path.join(tempDir('loop-guard-log-'), 'transcript.jsonl');
  fs.writeFileSync(transcript, '');
  return { tmp, transcript, id: 'session-' + path.basename(tmp) };
}

function fail(session, toolName, toolInput, { env = {}, isInterrupt = false } = {}) {
  const input = JSON.stringify({ session_id: session.id, transcript_path: session.transcript, cwd: session.tmp, hook_event_name: 'PostToolUseFailure', tool_name: toolName, tool_input: toolInput, tool_use_id: 't1', error: 'Exit code 1', is_interrupt: isInterrupt });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, BOSSY_ALWAYS_ON: '', TMPDIR: session.tmp, TMP: session.tmp, TEMP: session.tmp, ...env } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  if (!result.stdout) return '';
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(output.hookEventName, 'PostToolUseFailure');
  return output.additionalContext;
}

function appendToolUse(session, name, input, isError = false) {
  const id = 'x' + Math.random();
  const use = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } };
  const result = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'ok' }] } };
  fs.appendFileSync(session.transcript, JSON.stringify(use) + '\n' + JSON.stringify(result) + '\n');
}

const bash = (command) => ['Bash', { command, description: 'run' }];

test('the second identical failure with no edit in between gets a stop directive naming it', () => {
  const session = newSession();
  assert.equal(fail(session, ...bash('npm test')), '');
  const context = fail(session, ...bash('npm test'));
  assert.match(context, /^loop-guard: Bash \x60npm test\x60 failed 2 times in a row with no edit between\. Stop retrying: fix the cause, change approach, or report blocked\.$/);
  assert.match(fail(session, ...bash('npm test')), /failed 3 times/);
});

test('different commands and different tools count apart', () => {
  const session = newSession();
  assert.equal(fail(session, ...bash('npm test')), '');
  assert.equal(fail(session, ...bash('npm run lint')), '');
  assert.equal(fail(session, 'Read', { file_path: '/a.js' }), '');
  assert.match(fail(session, 'Read', { file_path: '/a.js' }), /^loop-guard: Read failed 2 times/);
});

test('an edit between two failures resets the count', () => {
  const session = newSession();
  assert.equal(fail(session, ...bash('npm test')), '');
  appendToolUse(session, 'Edit', { file_path: '/a.js' });
  assert.equal(fail(session, ...bash('npm test')), '');
  appendToolUse(session, 'Read', { file_path: '/a.js' });
  assert.match(fail(session, ...bash('npm test')), /failed 2 times/);
});

test('an edit sent with the failing call and finished after the failure resets the count', () => {
  const session = newSession();
  const use = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'npm test' } }, { type: 'tool_use', id: 'e1', name: 'Edit', input: { file_path: '/a.js' } }] } };
  fs.appendFileSync(session.transcript, JSON.stringify(use) + '\n');
  assert.equal(fail(session, ...bash('npm test')), '');
  const result = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'e1', is_error: false, content: 'ok' }] } };
  fs.appendFileSync(session.transcript, JSON.stringify(result) + '\n');
  assert.equal(fail(session, ...bash('npm test')), '');
});

test('a failed edit is no edit, so an Edit that keeps failing is a loop too', () => {
  const session = newSession();
  const input = { file_path: '/a.js', old_string: 'x', new_string: 'y' };
  appendToolUse(session, 'Edit', input, true);
  assert.equal(fail(session, 'Edit', input), '');
  appendToolUse(session, 'Edit', input, true);
  assert.match(fail(session, 'Edit', input), /^loop-guard: Edit failed 2 times/);
});

test('sessions count apart, and clear or compact starts the count again', () => {
  const session = newSession();
  const other = { ...newSession(), tmp: session.tmp };
  assert.equal(fail(session, ...bash('npm test')), '');
  assert.equal(fail(other, ...bash('npm test')), '');
  for (const source of ['clear', 'compact']) {
    const input = JSON.stringify({ session_id: session.id, cwd: session.tmp, hook_event_name: 'SessionStart', source });
    assert.equal(spawnSync(process.execPath, [SESSION_HOOK], { input, encoding: 'utf8', env: { ...process.env, TMPDIR: session.tmp, TMP: session.tmp, TEMP: session.tmp } }).status, 0);
    assert.equal(fail(session, ...bash('npm test')), '');
  }
  assert.match(fail(other, ...bash('npm test')), /failed 2 times/);
});

test('the count lives in an owner-only state file under the temp directory', () => {
  const session = newSession();
  fail(session, ...bash('npm test'));
  const dir = path.join(session.tmp, 'bossy');
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.startsWith('loop-guard-')).length, 1);
});

test('an interrupt, BOSSY_ALWAYS_ON=0 and broken input are ignored', () => {
  const session = newSession();
  fail(session, ...bash('npm test'), { isInterrupt: true });
  assert.equal(fail(session, ...bash('npm test'), { isInterrupt: true }), '');
  const quiet = newSession();
  fail(quiet, ...bash('npm test'), { env: { BOSSY_ALWAYS_ON: '0' } });
  assert.equal(fail(quiet, ...bash('npm test'), { env: { BOSSY_ALWAYS_ON: '0' } }), '');
  for (const input of ['', 'nope', '[]', '{"tool_name":"Bash"}']) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, TMPDIR: quiet.tmp } });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
  }
});
