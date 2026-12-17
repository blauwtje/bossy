#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p .
cat > package.json <<'EOF_FILE'
{
  "name": "hooks",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_FILE
mkdir -p scripts/hooks
cat > scripts/hooks/agent-guard.mjs <<'EOF_FILE'
export function guardAgent(lines) {
  if (lines.length === 0) return null;
  return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: lines.join('\n') } }, fingerprint: String(Date.now()) };
}
EOF_FILE
mkdir -p scripts/hooks
cat > scripts/hooks/route-correction.mjs <<'EOF_FILE'
import { runHook } from '../lib/hook-io.mjs';

runHook((event) => {
  const text = 'route-correction: user floor ' + event.floor + ' saved for 90 days.';
  return { json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } }, fingerprint: String(Date.now()) };
});
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/hook-io.mjs <<'EOF_FILE'
import fs from 'node:fs';
import process from 'node:process';
import { keyOf, sessionStateFile, withLock, writeAtomic } from './state-files.mjs';

const BOM = String.fromCharCode(0xfeff);

function readEvent() {
  try {
    const text = fs.readFileSync(0, 'utf8');
    const raw = (text.startsWith(BOM) ? text.slice(1) : text).trim();
    const event = raw ? JSON.parse(raw) : null;
    return event !== null && typeof event === 'object' && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

const SHOWN_FILE = 'hook-shown';

function messagesOf(result) {
  const output = result.json?.hookSpecificOutput;
  return [
    { part: 'stderr', text: result.stderr },
    { part: 'additionalContext', text: output?.additionalContext },
    { part: 'systemMessage', text: result.json?.systemMessage }
  ].filter(({ text }) => typeof text === 'string' && text !== '');
}

function withoutParts(result, dropped) {
  const next = { ...result };
  if (dropped.has('stderr')) {
    delete next.stderr;
    next.exitCode = 0;
  }
  if (next.json === undefined || !(dropped.has('additionalContext') || dropped.has('systemMessage'))) return next;
  const json = { ...next.json };
  if (dropped.has('systemMessage')) delete json.systemMessage;
  if (dropped.has('additionalContext')) {
    const { additionalContext, ...output } = json.hookSpecificOutput;
    if (Object.keys(output).some((name) => name !== 'hookEventName')) json.hookSpecificOutput = output;
    else delete json.hookSpecificOutput;
  }
  if (Object.keys(json).length > 0) next.json = json;
  else delete next.json;
  return next;
}

function dropShownMessages(event, result) {
  if (typeof event.session_id !== 'string' || event.session_id === '' || event.hook_event_name === 'SessionStart') return result;
  const keyFor = ({ text }) => keyOf([event.session_id, event.transcript_path, event.hook_event_name, text, result.fingerprint].join('\0'));
  const file = sessionStateFile(SHOWN_FILE, event.session_id);
  return withLock(file, () => {
    const shown = new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
    const messages = messagesOf(result);
    const dropped = new Set(messages.filter((message) => shown.has(keyFor(message))).map(({ part }) => part));
    if (dropped.size < messages.length) writeAtomic(file, JSON.stringify([...shown, ...messages.map(keyFor)]));
    return withoutParts(result, dropped);
  });
}

function dedupe(event, result) {
  try {
    return dropShownMessages(event, result);
  } catch {
    return result;
  }
}

export function runHook(handle) {
  const event = readEvent();
  if (event === null) return;
  try {
    const handled = handle(event);
    if (!handled) return;
    const result = dedupe(event, handled);
    if (result.json !== undefined) fs.writeSync(1, JSON.stringify(result.json));
    if (result.stderr !== undefined) fs.writeSync(2, result.stderr);
    process.exitCode = result.exitCode ?? 0;
  } catch {
    process.exitCode = 0;
  }
}
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/state-files.mjs <<'EOF_FILE'
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const LOCK_WAIT_MS = 2000;
const STALE_LOCK_MS = 10000;
const LOCK_RETRY_MS = 10;
const SLEEPER = new Int32Array(new SharedArrayBuffer(4));

export function stateDir() {
  const dir = path.join(os.tmpdir(), 'bossy');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export const keyOf = (text) => crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 16);

export const sessionStateFile = (name, sessionId) => path.join(stateDir(), name + '-' + keyOf(sessionId) + '.json');

export function writeAtomic(file, text) {
  const temporary = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex');
  fs.writeFileSync(temporary, text);
  fs.renameSync(temporary, file);
}

function tryLock(lock) {
  try {
    fs.mkdirSync(lock);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  try {
    if (Date.now() - fs.statSync(lock).mtimeMs > STALE_LOCK_MS) fs.rmdirSync(lock);
  } catch {}
  return false;
}

export function withLock(file, change) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = file + '.lock';
  const deadline = Date.now() + LOCK_WAIT_MS;
  while (!tryLock(lock)) {
    if (Date.now() > deadline) throw new Error('cannot change ' + file + ': ' + lock + ' stays locked');
    Atomics.wait(SLEEPER, 0, 0, LOCK_RETRY_MS);
  }
  try {
    return change();
  } finally {
    fs.rmdirSync(lock);
  }
}

export const appendLine = (file, line) => withLock(file, () => fs.appendFileSync(file, line + '\n'));
EOF_FILE
mkdir -p tests
cat > tests/hook-io.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const HOOK_IO = pathToFileURL(path.resolve('scripts/lib/hook-io.mjs')).href;
const SCRIPT = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hook-io-script-')), 'echo-hook.mjs');
fs.writeFileSync(SCRIPT, `import { runHook } from ${JSON.stringify(HOOK_IO)};\nrunHook((event) => event.result);\n`);

const BLOCK = { exitCode: 2, stderr: 'hook: app.js changed\n' };
const context = (hookEventName, text, extra = {}) => ({ json: { hookSpecificOutput: { hookEventName, additionalContext: text, ...extra } } });

function newState() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-io-tmp-'));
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
EOF_FILE
git add -A
git commit -q -m "base"
mkdir -p scripts/hooks
cat > scripts/hooks/agent-guard.mjs <<'EOF_FILE'
export function guardAgent(lines) {
  if (lines.length === 0) return null;
  return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: lines.join('\n') } } };
}
EOF_FILE
mkdir -p scripts/hooks
cat > scripts/hooks/route-correction.mjs <<'EOF_FILE'
import { runHook } from '../lib/hook-io.mjs';

runHook((event) => {
  const text = 'route-correction: user floor ' + event.floor + ' saved for 90 days.';
  return { json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } } };
});
EOF_FILE
mkdir -p scripts/lib
cat > scripts/lib/hook-io.mjs <<'EOF_FILE'
import fs from 'node:fs';
import process from 'node:process';

const BOM = String.fromCharCode(0xfeff);

function readEvent() {
  try {
    const text = fs.readFileSync(0, 'utf8');
    const raw = (text.startsWith(BOM) ? text.slice(1) : text).trim();
    const event = raw ? JSON.parse(raw) : null;
    return event !== null && typeof event === 'object' && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

export function runHook(handle) {
  const event = readEvent();
  if (event === null) return;
  try {
    const result = handle(event);
    if (!result) return;
    if (result.json !== undefined) fs.writeSync(1, JSON.stringify(result.json));
    if (result.stderr !== undefined) fs.writeSync(2, result.stderr);
    process.exitCode = result.exitCode ?? 0;
  } catch {
    process.exitCode = 0;
  }
}
EOF_FILE
mkdir -p tests
cat > tests/hook-io.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const HOOK_IO = pathToFileURL(path.resolve('scripts/lib/hook-io.mjs')).href;
const SCRIPT = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hook-io-script-')), 'echo-hook.mjs');
fs.writeFileSync(SCRIPT, `import { runHook } from ${JSON.stringify(HOOK_IO)};\nrunHook((event) => event.result);\n`);

const BLOCK = { exitCode: 2, stderr: 'hook: app.js changed\n' };
const context = (hookEventName, text, extra = {}) => ({ json: { hookSpecificOutput: { hookEventName, additionalContext: text, ...extra } } });

function newState() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-io-tmp-'));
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
EOF_FILE
git add -A
git commit -q -m "change under review"
