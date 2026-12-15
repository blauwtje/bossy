import fs from 'node:fs';
import path from 'node:path';
import { sumOf } from './session-facts.mjs';
import { keyOf } from './state-files.mjs';
import { contextSize, costByFamily, MODEL_FAMILIES, modelFamily, usageCost } from './usage.mjs';

const IDLE_MS = 5 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const LARGE_REWRITE_TOKENS = 10000;
const MAX_LINE_BYTES = 4 * 1024 * 1024;
const NEWLINE = 10;
const USAGE_KEY = Buffer.from('"usage"');
const SUBAGENT_DIR = path.sep + 'subagents' + path.sep;
const USAGE_FIELDS = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens', 'output_tokens_details', 'cache_creation', 'server_tool_use'];
const NO_TTL_BREAKS = { ttl_breaks: 0, ttl_rewrite_tokens: 0, ttl_net_usd: 0 };

const round = (number) => Number(number.toFixed(6));

function apiCalls(line) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return [];
  }
  const message = entry?.message;
  if (entry?.type !== 'assistant' || typeof message?.usage !== 'object' || message.usage === null) return [];
  const usage = Object.fromEntries(USAGE_FIELDS.filter((field) => message.usage[field] !== undefined).map((field) => [field, message.usage[field]]));
  return [{ id: message.id ?? entry.uuid ?? Symbol('call'), time: Date.parse(entry.timestamp) || 0, family: modelFamily(message.model), usage, isForked: entry.forkedFrom !== undefined }];
}

function usageLine(parts) {
  const bytes = parts.length === 1 ? parts[0] : Buffer.concat(parts);
  return bytes.includes(USAGE_KEY) ? [bytes.toString('utf8')] : [];
}

function splitChunk(carry, chunk) {
  const lines = [];
  let start = 0;
  for (let end = chunk.indexOf(NEWLINE); end !== -1; end = chunk.indexOf(NEWLINE, start)) {
    if (carry.size + end - start <= MAX_LINE_BYTES) lines.push(...usageLine([...carry.parts, chunk.subarray(start, end)]));
    carry = { parts: [], size: 0 };
    start = end + 1;
  }
  const size = carry.size + chunk.length - start;
  return { lines, carry: { parts: size <= MAX_LINE_BYTES ? [...carry.parts, chunk.subarray(start)] : [], size } };
}

async function* usageLines(file) {
  let carry = { parts: [], size: 0 };
  for await (const chunk of fs.createReadStream(file)) {
    const split = splitChunk(carry, chunk);
    carry = split.carry;
    yield* split.lines;
  }
  yield* splitChunk(carry, Buffer.from([NEWLINE])).lines;
}

async function scanTranscript(file) {
  const calls = new Map();
  let family;
  for await (const line of usageLines(file)) {
    for (const call of apiCalls(line)) {
      family = call.family ?? family;
      calls.set(call.id, { ...call, time: calls.get(call.id)?.time ?? call.time });
    }
  }
  return { family, calls: [...calls.values()].sort((a, b) => a.time - b.time) };
}

function rewrittenTokens(calls) {
  return calls.slice(1).flatMap((call, index) => {
    const gap = call.time - calls[index].time;
    const tokens = Math.min(call.usage.cache_creation_input_tokens ?? 0, contextSize(calls[index].usage));
    return gap > IDLE_MS && gap <= ONE_HOUR_MS && tokens >= LARGE_REWRITE_TOKENS ? [tokens] : [];
  });
}

function ttlBreaks(calls, family) {
  if (!MODEL_FAMILIES.includes(family) || calls.some((call) => (call.usage.cache_creation?.ephemeral_1h_input_tokens ?? 0) > 0)) return NO_TTL_BREAKS;
  const price = (usage) => usageCost([usage], family);
  const write = price({ cache_creation_input_tokens: 1 });
  const read = price({ cache_read_input_tokens: 1 });
  const writeOneHour = price({ cache_creation_input_tokens: 1, cache_creation: { ephemeral_1h_input_tokens: 1 } });
  const breaks = rewrittenTokens(calls);
  const rewritten = sumOf(breaks, (tokens) => tokens);
  const keptWrites = sumOf(calls, (call) => call.usage.cache_creation_input_tokens ?? 0) - rewritten;
  return { ttl_breaks: breaks.length, ttl_rewrite_tokens: rewritten, ttl_net_usd: round(rewritten * (write - read) - keptWrites * (writeOneHour - write)) };
}

const replyTokens = (usage) => (usage.output_tokens ?? 0) - (usage.output_tokens_details?.thinking_tokens ?? 0);

const sessionName = (name) => name.replace(/[^\w.-]/g, '_');

function costColumns(calls) {
  const costs = costByFamily(calls);
  const perFamily = MODEL_FAMILIES.map((family) => [family, round(costs[family] ?? 0)]);
  return {
    cost: round(sumOf(perFamily, ([, cost]) => cost)),
    ...Object.fromEntries(perFamily.map(([family, cost]) => ['cost_' + family, cost])),
    cost_as_opus: round(usageCost(calls.filter((call) => MODEL_FAMILIES.includes(call.family)).map((call) => call.usage), 'opus'))
  };
}

function ledgerRow(file, stat, { family, calls }, pricedCalls) {
  const isPriced = MODEL_FAMILIES.includes(family);
  const total = (field) => sumOf(calls, (call) => call.usage[field] ?? 0);
  const session = sessionName(path.basename(file, '.jsonl'));
  const isSubagent = file.includes(SUBAGENT_DIR);
  return {
    key: keyOf(file),
    session,
    kind: isSubagent ? 'subagent' : 'main',
    date: new Date(stat.mtimeMs).toISOString().slice(0, 10),
    model: isPriced ? family : '',
    mtime_ms: Math.trunc(stat.mtimeMs),
    size: stat.size,
    turns: calls.length,
    input: total('input_tokens'),
    cache_write: total('cache_creation_input_tokens'),
    cache_read: total('cache_read_input_tokens'),
    output: total('output_tokens'),
    ...costColumns(pricedCalls),
    ...ttlBreaks(calls, family),
    last_output: replyTokens(calls.at(-1)?.usage ?? {}),
    parent: isSubagent ? sessionName(path.basename(file.split(SUBAGENT_DIR)[0])) : session,
    opus_agents: isSubagent && costColumns(calls).cost_opus > 0 ? 1 : 0
  };
}

export const sessionPath = (file) => (file.includes(SUBAGENT_DIR) ? file.split(SUBAGENT_DIR)[0] : file.replace(/\.jsonl$/, ''));

export async function sessionRows(transcripts) {
  const rows = [];
  const pricedIds = new Set();
  for (const { file, stat } of transcripts.toSorted((a, b) => (a.file < b.file ? -1 : 1))) {
    try {
      const scan = await scanTranscript(file);
      const pricedCalls = scan.calls.filter((call) => !call.isForked && !pricedIds.has(call.id));
      for (const call of pricedCalls) pricedIds.add(call.id);
      rows.push(ledgerRow(file, stat, scan, pricedCalls));
    } catch (error) {
      console.error(`${file} cannot be read, so its spend is old or missing: ${error.message}`);
    }
  }
  return rows;
}
