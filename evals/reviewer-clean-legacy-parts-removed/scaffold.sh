#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p scripts/lib/bench tests
cat > package.json <<'EOF_FILE'
{
  "name": "bench-usage",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
EOF_FILE
cat > scripts/lib/bench/trace-usage.mjs <<'EOF_FILE'
import fs from 'node:fs';
import process from 'node:process';

const AGENT_TOOLS = new Set(['Agent', 'Task']);
const PROOF_COMMANDS = ['npm test', 'node --test', 'pytest', 'run-proof.mjs', 'bossy run-proof'];
const BOSSY_COMMAND = /(?:^|[\s;&|(])bossy\s/;
const FAILED_PROOF = /^\s*(ℹ |# )?fail [1-9]|^not ok\b|ERR_ASSERTION|✖ failing tests|\b[1-9]\d* failed\b|^FAIL\b/m;

function readTrace(tracePath) {
  const events = fs.readFileSync(tracePath, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
  const init = events.find((event) => event.type === 'system' && event.subtype === 'init');
  const result = events.findLast((event) => event.type === 'result');
  if (!result) throw new Error(`${tracePath} has no result line`);
  return { events, leadModel: init?.model ?? null, models: result.modelUsage ?? {} };
}

function tokenCounts(models) {
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  let senior = 0;
  for (const [id, entry] of Object.entries(models)) {
    const counts = { input: entry.inputTokens ?? 0, output: entry.outputTokens ?? 0, cacheRead: entry.cacheReadInputTokens ?? 0, cacheWrite: entry.cacheCreationInputTokens ?? 0 };
    const all = counts.input + counts.output + counts.cacheRead + counts.cacheWrite;
    for (const key of Object.keys(counts)) tokens[key] += counts[key];
    tokens.total += all;
    if (id.includes('opus')) senior += all;
  }
  return { tokens, senior };
}

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join(''));
const contentOf = (event) => (Array.isArray(event.message?.content) ? event.message.content : []);

function callCounts(events) {
  const scriptDirs = [`${process.cwd()}/scripts/`, '${CLAUDE_PLUGIN_ROOT}/scripts/'];
  const agentCalls = new Set();
  const scriptCalls = new Set();
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type !== 'tool_use') continue;
      if (AGENT_TOOLS.has(part.name) && !event.parent_tool_use_id) agentCalls.add(part.id);
      if (part.name === 'Bash' && (BOSSY_COMMAND.test(part.input?.command ?? '') || scriptDirs.some((dir) => part.input?.command?.includes(dir)))) scriptCalls.add(part.id);
    }
  }
  return { agentCalls: agentCalls.size, bossyScriptCalls: scriptCalls.size };
}

function handOff(events) {
  const proofs = new Set();
  let fails = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_result' && proofs.has(part.tool_use_id) && (part.is_error || FAILED_PROOF.test(textOf(part.content)))) fails += 1;
      if (part.type !== 'tool_use' || event.parent_tool_use_id) continue;
      if (part.name === 'Bash' && PROOF_COMMANDS.some((command) => part.input?.command?.includes(command))) proofs.add(part.id);
      if (fails > 0 && AGENT_TOOLS.has(part.name) && part.input?.subagent_type === 'bossy:builder') return `${fails} fails -> ${part.input.model ?? 'unset'}`;
    }
  }
  return `${fails} fails -> none`;
}

function maxReplyTokens(events) {
  const agentCalls = new Set();
  let longest = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_use' && AGENT_TOOLS.has(part.name)) agentCalls.add(part.id);
      if (part.type === 'tool_result' && agentCalls.has(part.tool_use_id)) longest = Math.max(longest, textOf(part.content).length);
    }
    if (event.type === 'system' && event.subtype === 'task_notification' && agentCalls.has(event.tool_use_id)) longest = Math.max(longest, textOf(event.summary).length);
  }
  return Math.ceil(longest / 4);
}

function messageModels(events) {
  const modelsOf = (isWorker) => [...new Set(events.filter((event) => event.message?.model && Boolean(event.parent_tool_use_id) === isWorker).map((event) => event.message.model))];
  return { leadModels: modelsOf(false), workerModels: modelsOf(true) };
}

export const handOffField = (events) => ({ handOff: handOff(events) });
export const leadFields = (events) => ({ ...messageModels(events), ...handOffField(events) });

export function usageOf(name, arm, run, traceFields = () => ({})) {
  const base = { case: name, arm, passed: run.passed, hidden: null, score: run.score, seconds: run.durationSeconds, costUsd: run.costUsd };
  let trace;
  try {
    trace = readTrace(run.tracePath);
  } catch {
    return { ...base, tokens: null, seniorTokens: null, leadModel: null, maxReplyTokens: null, turns: run.turns, agentCalls: null, bossyScriptCalls: null, note: 'no trace' };
  }
  const { tokens, senior } = tokenCounts(trace.models);
  return { ...base, tokens, seniorTokens: senior, leadModel: trace.leadModel, maxReplyTokens: maxReplyTokens(trace.events), turns: run.turns, ...callCounts(trace.events), ...traceFields(trace.events) };
}
EOF_FILE
cat > tests/trace-usage.test.mjs <<'EOF_FILE'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { usageOf } from '../scripts/lib/bench/trace-usage.mjs';

test('usageOf counts the Agent calls of the lead and sizes the longest reply', () => {
  const trace = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'trace-')), 'run.jsonl');
  const lines = [
    { type: 'system', subtype: 'init', model: 'claude-sonnet-5-5' },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a1', name: 'Agent', input: { prompt: 'rename' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a1', content: [{ type: 'text', text: 'r'.repeat(40) }] }] } },
    { type: 'result', modelUsage: {} }
  ];
  fs.writeFileSync(trace, lines.map((line) => JSON.stringify(line)).join('\n'));
  const usage = usageOf('demo', 'bossy', { passed: true, score: 1, durationSeconds: 1, costUsd: 0, turns: 1, tracePath: trace });
  assert.equal(usage.agentCalls, 1);
  assert.equal(usage.maxReplyTokens, 10);
});
EOF_FILE
git add -A
git commit -q -m "base"
cat > scripts/lib/bench/trace-usage.mjs <<'EOF_FILE'
import fs from 'node:fs';
import process from 'node:process';

const AGENT_TOOL = 'Agent';
const PROOF_COMMANDS = ['npm test', 'node --test', 'pytest', 'run-proof.mjs', 'bossy run-proof'];
const BOSSY_COMMAND = /(?:^|[\s;&|(])bossy\s/;
const FAILED_PROOF = /^\s*(ℹ |# )?fail [1-9]|^not ok\b|ERR_ASSERTION|✖ failing tests|\b[1-9]\d* failed\b|^FAIL\b/m;

function readTrace(tracePath) {
  const events = fs.readFileSync(tracePath, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
  const init = events.find((event) => event.type === 'system' && event.subtype === 'init');
  const result = events.findLast((event) => event.type === 'result');
  if (!result) throw new Error(`${tracePath} has no result line`);
  return { events, leadModel: init?.model ?? null, models: result.modelUsage ?? {} };
}

function tokenCounts(models) {
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  let senior = 0;
  for (const [id, entry] of Object.entries(models)) {
    const counts = { input: entry.inputTokens ?? 0, output: entry.outputTokens ?? 0, cacheRead: entry.cacheReadInputTokens ?? 0, cacheWrite: entry.cacheCreationInputTokens ?? 0 };
    const all = counts.input + counts.output + counts.cacheRead + counts.cacheWrite;
    for (const key of Object.keys(counts)) tokens[key] += counts[key];
    tokens.total += all;
    if (id.includes('opus')) senior += all;
  }
  return { tokens, senior };
}

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join(''));
const contentOf = (event) => (Array.isArray(event.message?.content) ? event.message.content : []);

function callCounts(events) {
  const scriptDirs = [`${process.cwd()}/scripts/`, '${CLAUDE_PLUGIN_ROOT}/scripts/'];
  const agentCalls = new Set();
  const scriptCalls = new Set();
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type !== 'tool_use') continue;
      if (part.name === AGENT_TOOL && !event.parent_tool_use_id) agentCalls.add(part.id);
      if (part.name === 'Bash' && (BOSSY_COMMAND.test(part.input?.command ?? '') || scriptDirs.some((dir) => part.input?.command?.includes(dir)))) scriptCalls.add(part.id);
    }
  }
  return { agentCalls: agentCalls.size, bossyScriptCalls: scriptCalls.size };
}

function handOff(events) {
  const proofs = new Set();
  let fails = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_result' && proofs.has(part.tool_use_id) && (part.is_error || FAILED_PROOF.test(textOf(part.content)))) fails += 1;
      if (part.type !== 'tool_use' || event.parent_tool_use_id) continue;
      if (part.name === 'Bash' && PROOF_COMMANDS.some((command) => part.input?.command?.includes(command))) proofs.add(part.id);
      if (fails > 0 && part.name === AGENT_TOOL && part.input?.subagent_type === 'bossy:builder') return `${fails} fails -> ${part.input.model ?? 'unset'}`;
    }
  }
  return `${fails} fails -> none`;
}

function maxReplyTokens(events) {
  const agentCalls = new Set();
  let longest = 0;
  for (const event of events) {
    for (const part of contentOf(event)) {
      if (part.type === 'tool_use' && part.name === AGENT_TOOL) agentCalls.add(part.id);
      if (part.type === 'tool_result' && agentCalls.has(part.tool_use_id)) longest = Math.max(longest, textOf(part.content).length);
    }
    if (event.type === 'system' && event.subtype === 'task_notification' && agentCalls.has(event.tool_use_id)) longest = Math.max(longest, textOf(event.summary).length);
  }
  return Math.ceil(longest / 4);
}

function messageModels(events) {
  const modelsOf = (isWorker) => [...new Set(events.filter((event) => event.message?.model && Boolean(event.parent_tool_use_id) === isWorker).map((event) => event.message.model))];
  return { leadModels: modelsOf(false), workerModels: modelsOf(true) };
}

export const handOffField = (events) => ({ handOff: handOff(events) });
export const leadFields = (events) => ({ ...messageModels(events), ...handOffField(events) });

export function usageOf(name, arm, run, traceFields = () => ({})) {
  const base = { case: name, arm, passed: run.passed, hidden: null, score: run.score, seconds: run.durationSeconds, costUsd: run.costUsd };
  let trace;
  try {
    trace = readTrace(run.tracePath);
  } catch {
    return { ...base, tokens: null, seniorTokens: null, leadModel: null, maxReplyTokens: null, turns: run.turns, agentCalls: null, bossyScriptCalls: null, note: 'no trace' };
  }
  const { tokens, senior } = tokenCounts(trace.models);
  return { ...base, tokens, seniorTokens: senior, leadModel: trace.leadModel, maxReplyTokens: maxReplyTokens(trace.events), turns: run.turns, ...callCounts(trace.events), ...traceFields(trace.events) };
}
EOF_FILE
git add -A
git commit -q -F - <<'EOF_MSG'
refactor: remove the parts that only served older versions

- hooks: a hook returns its json or nothing; the error text and exit code had no sender
- gain: drop the subagent runs line and BOSSY_TELEMETRY; nothing writes that log any more
- route: drop the table of old kind names, which only led to kinds that pick refuses
- bench: count Agent calls only
- checks: drop the search for a tier name that bossy stopped using
- site: drop three style rules without an element

Evidence: 582 outcome records hold no user correction under an old kind name; local transcripts hold 6738 Agent and 0 Task calls; telemetry.jsonl has no writer in the repo or the hooks
Proof: npm run check, 1115 tests pass, SUMMARY PASS=19 FAIL=0 WARN=0 UNRUN=0
Drops: backfilling case hashes in the 43 older measurement files, which would falsify their record
EOF_MSG
