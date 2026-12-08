import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { costPerTurn, countUserTurns } = await import(pathToFileURL(path.join(process.cwd(), 'src/turns.js')).href);
const typed = (content, promptId) => ({ type: 'user', promptId, uuid: `${promptId}-${Math.random()}`, message: { role: 'user', content } });
const summary = { type: 'user', isCompactSummary: true, promptId: 'p9', message: { role: 'user', content: 'This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion.' } };

test('the same short answer typed again later is counted each time', () => {
  assert.equal(countUserTurns([typed('ja', 'p1'), typed('fix it', 'p2'), typed('ja', 'p3'), typed('ja', 'p4')]), 4);
});

test('one prompt logged twice under the same promptId counts once', () => {
  const entries = [typed('fix it', 'p1'), typed('fix it', 'p1')];
  assert.equal(countUserTurns(entries), 1);
});

test('compaction summaries are not user turns', () => {
  assert.equal(countUserTurns([typed('start', 'p1'), summary, typed('go on', 'p2')]), 2);
  assert.equal(costPerTurn([typed('start', 'p1'), summary, typed('go on', 'p2')], 4), 2);
});

test('tool results and meta lines stay out', () => {
  const toolResult = { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } };
  const meta = { type: 'user', isMeta: true, message: { role: 'user', content: 'caveat' } };
  assert.equal(countUserTurns([typed('go', 'p1'), toolResult, meta]), 1);
});
