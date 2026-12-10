import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/subagent-telemetry.mjs');

function transcript(lines) {
  const file = path.join(tempDir('telemetry-agent-'), 'agent.jsonl');
  fs.writeFileSync(file, lines.map((line) => (typeof line === 'string' ? line : JSON.stringify(line))).join('\n') + '\n');
  return file;
}

const turn = (id, usage, model = 'claude-sonnet-5-5') => ({ type: 'assistant', message: { id, model, usage } });

function stop(agentTranscript, { agentType = 'bossy:builder', log = path.join(tempDir('telemetry-log-'), 'nested', 'telemetry.jsonl') } = {}) {
  const input = JSON.stringify({ session_id: 's1', cwd: '/tmp', hook_event_name: 'SubagentStop', stop_hook_active: false, agent_id: 'a1', agent_type: agentType, agent_transcript_path: agentTranscript });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, BOSSY_TELEMETRY: log } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  return fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line)) : [];
}

test('a bossy subagent stop appends its model, effort, tokens, cost, turns and largest reply', () => {
  const file = transcript([
    turn('m1', { input_tokens: 1000, cache_read_input_tokens: 9000, output_tokens: 200 }),
    turn('m1', { input_tokens: 1000, cache_read_input_tokens: 9000, output_tokens: 200 }),
    { type: 'api-request-blob', message: { output_config: { effort: 'high' } } },
    turn('m2', { input_tokens: 500, cache_read_input_tokens: 20000, output_tokens: 1500 })
  ]);
  const [entry] = stop(file);
  assert.deepEqual(Object.keys(entry).sort(), ['agent', 'cost', 'date', 'effort', 'max_reply_tokens', 'model', 'tokens', 'turns']);
  assert.equal(entry.agent, 'bossy:builder');
  assert.equal(entry.model, 'sonnet');
  assert.equal(entry.effort, 'high');
  assert.equal(entry.tokens, 20500);
  assert.equal(entry.turns, 2);
  assert.equal(entry.max_reply_tokens, 1500);
  assert.ok(Math.abs(entry.cost - (1500 * 2 + 29000 * 0.1 + 1700 * 10) / 1e6) < 1e-12, String(entry.cost));
  assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('each stop appends one more line', () => {
  const log = path.join(tempDir('telemetry-log-'), 'telemetry.jsonl');
  const file = transcript([turn('m1', { input_tokens: 10, output_tokens: 1 })]);
  stop(file, { log });
  assert.equal(stop(file, { log }).length, 2);
});

test('a missing, unreadable or usage-free transcript and a non-bossy agent write nothing', () => {
  const unreadable = transcript([turn('m1', { input_tokens: 10, output_tokens: 1 })]);
  fs.chmodSync(unreadable, 0o000);
  for (const file of [undefined, path.join(tempDir('telemetry-agent-'), 'gone.jsonl'), unreadable, transcript(['{"type":"user"}', 'not json'])]) {
    assert.deepEqual(stop(file), []);
  }
  assert.deepEqual(stop(transcript([turn('m1', { input_tokens: 10, output_tokens: 1 })]), { agentType: 'general-purpose' }), []);
});

test('a transcript without a known model family writes nothing', () => {
  assert.deepEqual(stop(transcript([turn('m1', { input_tokens: 10, output_tokens: 1 }, 'gpt-5')])), []);
});

test('broken input exits 0 quietly', () => {
  for (const input of ['', 'x', '[]']) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
  }
});
