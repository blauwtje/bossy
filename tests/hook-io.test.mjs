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

const BLOCK = { exitCode: 2, stderr: 'hook: app.js changed\n' };
const context = (hookEventName, text, extra = {}) => ({ json: { hookSpecificOutput: { hookEventName, additionalContext: text, ...extra } } });

function newState() {
  const tmp = tempDir('hook-io-tmp-');
  return (event) => {
    const input = JSON.stringify({ session_id: 's1', transcript_path: '/t/one.jsonl', hook_event_name: 'Stop', ...event });
    const result = spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8', env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
    return { status: result.status, stderr: result.stderr, json: result.stdout ? JSON.parse(result.stdout) : null };
  };
}

test('a hook result keeps its json, stderr and exit code when the same event comes twice', () => {
  const run = newState();
  const json = { systemMessage: 'note', ...context('PreToolUse', 'cap it', { updatedInput: { timeout: 5 } }).json };
  const result = { ...BLOCK, json };
  const shown = { status: 2, stderr: BLOCK.stderr, json };
  assert.deepEqual(run({ result }), shown);
  assert.deepEqual(run({ result }), shown);
});

test('a hook that returns nothing prints nothing and exits 0', () => {
  assert.deepEqual(newState()({ result: null }), { status: 0, stderr: '', json: null });
});
