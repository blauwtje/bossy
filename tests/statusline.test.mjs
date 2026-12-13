import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

import { markSession, setLine, setMode } from '../scripts/lib/mode.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

function freshHome() {
  const root = tempDir('statusline-');
  process.env.BOSSY_HOME = path.join(root, 'home');
  return root;
}

const run = (input, color = { NO_COLOR: '1' }) =>
  spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/statusline.mjs')], { encoding: 'utf8', input, env: { ...process.env, NO_COLOR: '', ...color } });

function lineFor(sessionId, color) {
  const result = run(JSON.stringify({ session_id: sessionId, transcript_path: '/nonexistent/abc.jsonl' }), color);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const GRAY = (text) => `\x1b[38;5;245m${text}\x1b[0m`;
const ZERO = '$0.00 · last turn $0.00';

test('mode full shows a green [BOSSY] badge', () => {
  freshHome();
  setMode('full');
  assert.equal(lineFor('abc', {}), `\x1b[32m[BOSSY]\x1b[0m ${GRAY(ZERO)}\n`);
});

test('mode lite shows a yellow [BOSSY lite] badge', () => {
  freshHome();
  setMode('lite');
  assert.equal(lineFor('abc', {}), `\x1b[33m[BOSSY lite]\x1b[0m ${GRAY(ZERO)}\n`);
});

test('mode off prints nothing', () => {
  freshHome();
  setMode('off');
  assert.equal(lineFor('abc', {}), '');
});

test('a missing mode file shows the lite badge, the mode after install', () => {
  freshHome();
  assert.equal(lineFor('abc', {}), `\x1b[33m[BOSSY lite]\x1b[0m ${GRAY(ZERO)}\n`);
});

test('a marked session shows the full badge while the global mode is off', () => {
  freshHome();
  setMode('off');
  markSession('abc');
  assert.equal(lineFor('abc', {}), `\x1b[32m[BOSSY]\x1b[0m ${GRAY(ZERO)}\n`);
  assert.equal(lineFor('other', {}), '');
});

test('NO_COLOR prints the plain badge', () => {
  freshHome();
  setMode('full');
  assert.equal(lineFor('abc'), `[BOSSY] ${ZERO}\n`);
  setMode('lite');
  assert.equal(lineFor('abc'), `[BOSSY lite] ${ZERO}\n`);
});

test('line off prints nothing', () => {
  freshHome();
  setMode('full');
  setLine('off');
  assert.equal(lineFor('abc', {}), '');
});

const assistant = (id, timestamp, model, tokens) => ({ type: 'assistant', timestamp, message: { id, model, usage: { input_tokens: tokens } } });
const prompt = (timestamp, content) => ({ type: 'user', timestamp, message: { content } });

function writeLines(file, entries) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
}

test('session cost counts main and subagent messages once, last turn only after the newest prompt', () => {
  const root = freshHome();
  setMode('full');
  const transcript = path.join(root, 'abc.jsonl');
  writeLines(transcript, [
    prompt('2026-12-13T10:00:00.000Z', 'first'),
    assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000),
    assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000),
    prompt('2026-12-13T10:01:00.000Z', [{ type: 'text', text: 'second' }]),
    assistant('b', '2026-12-13T10:01:01.000Z', 'claude-sonnet-5-5', 50000),
    { type: 'user', timestamp: '2026-12-13T10:01:02.000Z', message: { content: [{ type: 'tool_result' }] } },
    { type: 'user', isMeta: true, timestamp: '2026-12-13T10:01:03.000Z', message: { content: 'meta' } }
  ]);
  writeLines(path.join(root, 'abc', 'subagents', 'agent-1.jsonl'), [
    assistant('c', '2026-12-13T10:01:30.000Z', 'claude-opus-5', 50000),
    assistant('d', '2026-12-13T10:00:30.000Z', 'claude-opus-5', 50000)
  ]);
  const result = run(JSON.stringify({ session_id: 'abc', transcript_path: transcript }));
  assert.equal(result.stdout, '[BOSSY] $0.70 · last turn $0.30\n');
});

test('without a prompt the last turn equals the session cost', () => {
  const root = freshHome();
  setMode('lite');
  const transcript = path.join(root, 'abc.jsonl');
  writeLines(transcript, [assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000)]);
  const result = run(JSON.stringify({ session_id: 'abc', transcript_path: transcript }));
  assert.equal(result.stdout, '[BOSSY lite] $0.20 · last turn $0.20\n');
});

test('a prompt with no reply yet, such as a local command, keeps the last turn that has one', () => {
  const root = freshHome();
  setMode('full');
  const transcript = path.join(root, 'abc.jsonl');
  writeLines(transcript, [
    prompt('2026-12-13T10:00:00.000Z', 'first'),
    assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000),
    prompt('2026-12-13T10:01:00.000Z', 'second'),
    assistant('b', '2026-12-13T10:01:01.000Z', 'claude-sonnet-5-5', 50000),
    prompt('2026-12-13T10:02:00.000Z', '<command-name>/reload-plugins</command-name>')
  ]);
  const result = run(JSON.stringify({ session_id: 'abc', transcript_path: transcript }));
  assert.equal(result.stdout, '[BOSSY] $0.30 · last turn $0.10\n');
});

function lineForEntries(entries) {
  const root = freshHome();
  setMode('full');
  const transcript = path.join(root, 'abc.jsonl');
  fs.writeFileSync(transcript, entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
  const result = run(JSON.stringify({ session_id: 'abc', transcript_path: transcript }));
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('a null line in the transcript is skipped', () => {
  assert.equal(lineForEntries([prompt('2026-12-13T10:00:00.000Z', 'go'), null, assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000)]), '[BOSSY] $0.20 · last turn $0.20\n');
});

test('a compaction summary or a background-agent notification does not start a turn', () => {
  const entries = [
    prompt('2026-12-13T10:00:00.000Z', 'go'),
    assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000),
    { ...prompt('2026-12-13T10:00:02.000Z', 'summary'), isCompactSummary: true },
    assistant('b', '2026-12-13T10:00:03.000Z', 'claude-sonnet-5-5', 50000),
    { ...prompt('2026-12-13T10:00:04.000Z', '<task-notification>done</task-notification>'), origin: { kind: 'task-notification' } },
    assistant('c', '2026-12-13T10:00:05.000Z', 'claude-sonnet-5-5', 50000)
  ];
  assert.equal(lineForEntries(entries), '[BOSSY] $0.40 · last turn $0.40\n');
});

test('a reply without a timestamp does not move the turn boundary', () => {
  const entries = [
    prompt('2026-12-13T10:00:00.000Z', 'one'),
    assistant('a', '2026-12-13T10:00:01.000Z', 'claude-sonnet-5-5', 100000),
    prompt('2026-12-13T10:01:00.000Z', 'two'),
    assistant('b', '2026-12-13T10:01:01.000Z', 'claude-sonnet-5-5', 50000),
    { type: 'assistant', message: { id: 'c', model: 'claude-sonnet-5-5', usage: { input_tokens: 50000 } } }
  ];
  assert.equal(lineForEntries(entries), '[BOSSY] $0.40 · last turn $0.10\n');
});

test('empty stdin fails and prints nothing', () => {
  freshHome();
  const result = run('');
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
});
