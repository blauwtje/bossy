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
