import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK_IO = pathToFileURL(path.join(REPOSITORY_ROOT, 'scripts/lib/hook-io.mjs')).href;
const SCRIPT = path.join(tempDir('hook-io-script-'), 'echo-hook.mjs');
fs.writeFileSync(SCRIPT, `import { runHook } from ${JSON.stringify(HOOK_IO)};\nrunHook((event) => event.result);\n`);

const BLOCK = { exitCode: 2, stderr: 'stop-proof: app.js changed\n' };
const context = (hookEventName, text, extra = {}) => ({ json: { hookSpecificOutput: { hookEventName, additionalContext: text, ...extra } } });

function newState() {
  const tmp = tempDir('hook-io-tmp-');
  return (event) => {
    const input = JSON.stringify({ session_id: 's1', transcript_path: '/t/one.jsonl', hook_event_name: 'Stop', ...event });
    const result = spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8', env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
    return { status: result.status, stderr: result.stderr, json: result.stdout ? JSON.parse(result.stdout) : null };
  };
}

test('a stderr block shown once is dropped and exits 0 the second time in the same session', () => {
  const run = newState();
  const first = run({ result: BLOCK });
  assert.equal(first.status, 2);
  assert.equal(first.stderr, BLOCK.stderr);
  const second = run({ result: BLOCK });
  assert.equal(second.status, 0);
  assert.equal(second.stderr, '');
});

test('the same message is shown again for another fingerprint, transcript, event name, text or session', () => {
  const run = newState();
  run({ result: { ...BLOCK, fingerprint: 'a' } });
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'b' } }).status, 2);
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'a' }, transcript_path: '/t/two.jsonl' }).status, 2);
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'a' }, hook_event_name: 'SubagentStop' }).status, 2);
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'a', stderr: 'other\n' } }).status, 2);
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'a' }, session_id: 's2' }).status, 2);
  assert.equal(run({ result: { ...BLOCK, fingerprint: 'a' } }).status, 0);
});

test('without a session_id nothing is dropped', () => {
  const run = newState();
  assert.equal(run({ result: BLOCK, session_id: undefined }).status, 2);
  assert.equal(run({ result: BLOCK, session_id: undefined }).status, 2);
});

test('a repeated additionalContext or systemMessage is dropped from the json', () => {
  const run = newState();
  const result = { json: { systemMessage: 'note', hookSpecificOutput: { hookEventName: 'PostToolUseFailure', additionalContext: 'stop' } } };
  assert.deepEqual(run({ result, hook_event_name: 'PostToolUseFailure' }).json, result.json);
  const second = run({ result, hook_event_name: 'PostToolUseFailure' });
  assert.equal(second.status, 0);
  assert.equal(second.json, null);
});

test('updatedInput is never dropped, even when its additionalContext is', () => {
  const run = newState();
  const result = context('PreToolUse', 'cap it', { updatedInput: { timeout: 5 } });
  assert.deepEqual(run({ result, hook_event_name: 'PreToolUse' }).json, result.json);
  const second = run({ result, hook_event_name: 'PreToolUse' });
  assert.deepEqual(second.json, { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: { timeout: 5 } } });
});

test('SessionStart output is never dropped', () => {
  const run = newState();
  const result = { json: { systemMessage: 'hello', ...context('SessionStart', 'ctx').json } };
  assert.deepEqual(run({ result, hook_event_name: 'SessionStart' }).json, result.json);
  assert.deepEqual(run({ result, hook_event_name: 'SessionStart' }).json, result.json);
});
