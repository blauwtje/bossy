import assert from 'node:assert/strict';
import { test } from 'node:test';

import { costByFamily, readMessages, usageCost } from '../scripts/lib/usage.mjs';

const message = (family, usage) => ({ family, usage });

test('cost is split per model family and unpriced models are skipped', () => {
  const costs = costByFamily([
    message('sonnet', { input_tokens: 1000000 }),
    message('opus', { input_tokens: 1000000 }),
    message(undefined, { input_tokens: 1000000 })
  ]);
  assert.deepEqual(costs, { sonnet: 2, opus: 4 });
});

test('a web search costs one cent on top of the tokens', () => {
  const usage = { input_tokens: 15928, output_tokens: 1075, server_tool_use: { web_search_requests: 1, web_fetch_requests: 3 } };
  assert.equal(usageCost([usage], 'haiku').toFixed(7), '0.0121303');
});

const assistant = (id, model, usage) => ({ type: 'assistant', timestamp: '2026-12-13T10:00:00.000Z', message: { id, model, usage } });

test('two lines with the same message id count once, the last one wins', () => {
  const messages = readMessages([
    assistant('a', 'claude-sonnet-5-5', { input_tokens: 1, output_tokens: 1 }),
    assistant('a', 'claude-sonnet-5-5', { input_tokens: 1, output_tokens: 9 }),
    { type: 'user', message: { id: 'b', usage: { input_tokens: 5 } } }
  ]);
  assert.deepEqual(messages, [{ id: 'a', family: 'sonnet', usage: { input_tokens: 1, output_tokens: 9 }, ts: Date.parse('2026-12-13T10:00:00.000Z') }]);
});
