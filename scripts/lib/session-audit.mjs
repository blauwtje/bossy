import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { keyOf, withLock, writeAtomic } from './state-files.mjs';
import { contextSize, costByFamily, MODEL_FAMILIES, modelFamily, usageCost } from './usage.mjs';

const BOSSY_DIR = path.join(os.homedir(), '.claude', 'bossy');
const LEDGER_PATH = process.env.BOSSY_LEDGER_PATH || path.join(BOSSY_DIR, 'ledger.csv');
const CLAUDE_HOME = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const PROJECTS = path.join(CLAUDE_HOME, 'projects');

const DAY_MS = 24 * 60 * 60 * 1000;
const SCAN_WINDOW_MS = 30 * DAY_MS;
const IDLE_MS = 5 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const LARGE_REWRITE_TOKENS = 10000;
const MIN_TTL_GAIN_USD = 0.1;
const REPLY_BUDGET_TOKENS = 2000;
const MIN_WASTED_TOKENS = 10000;
const CLAUDE_MD_LINES = 200;
const MAX_LINE_BYTES = 4 * 1024 * 1024;
const NEWLINE = 10;
const USAGE_KEY = Buffer.from('"usage"');
const SUBAGENT_DIR = path.sep + 'subagents' + path.sep;
const USAGE_FIELDS = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens', 'output_tokens_details', 'cache_creation', 'server_tool_use'];
const TEXT_COLUMNS = ['key', 'session', 'kind', 'date', 'model', 'parent'];
const COLUMNS = ['key', 'session', 'kind', 'mtime_ms', 'size', 'date', 'model', 'turns', 'input', 'cache_write', 'cache_read', 'output', 'cost', 'ttl_breaks', 'ttl_rewrite_tokens', 'ttl_net_usd', 'last_output', 'parent', ...MODEL_FAMILIES.map((family) => 'cost_' + family), 'opus_agents', 'cost_as_opus'];
const HEADER = COLUMNS.join(',');
const NO_TTL_BREAKS = { ttl_breaks: 0, ttl_rewrite_tokens: 0, ttl_net_usd: 0 };

const sum = (items, read) => items.reduce((total, item) => total + read(item), 0);
const round = (number) => Number(number.toFixed(6));
const tokenText = (number) => number.toLocaleString('en-US');

function rowOfLine(line) {
  const values = line.split(',');
  if (values.length !== COLUMNS.length) return [];
  return [Object.fromEntries(COLUMNS.map((column, index) => [column, TEXT_COLUMNS.includes(column) ? values[index] : Number(values[index])]))];
}

function readLedger() {
  if (!fs.existsSync(LEDGER_PATH)) return [];
  const [header, ...lines] = fs.readFileSync(LEDGER_PATH, 'utf8').split('\n');
  return header === HEADER ? lines.flatMap(rowOfLine) : [];
}

const ledgerText = (rows) => [HEADER, ...rows.map((row) => COLUMNS.map((column) => row[column]).join(','))].join('\n') + '\n';

function recentTranscripts() {
  if (!fs.existsSync(PROJECTS)) return [];
  const since = Date.now() - SCAN_WINDOW_MS;
  return fs.readdirSync(PROJECTS, { recursive: true })
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => ({ file: path.join(PROJECTS, name), stat: fs.statSync(path.join(PROJECTS, name), { throwIfNoEntry: false }) }))
    .filter(({ stat }) => stat?.isFile() && stat.mtimeMs >= since);
}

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
  const rewritten = sum(breaks, (tokens) => tokens);
  const keptWrites = sum(calls, (call) => call.usage.cache_creation_input_tokens ?? 0) - rewritten;
  return { ttl_breaks: breaks.length, ttl_rewrite_tokens: rewritten, ttl_net_usd: round(rewritten * (write - read) - keptWrites * (writeOneHour - write)) };
}

const replyTokens = (usage) => (usage.output_tokens ?? 0) - (usage.output_tokens_details?.thinking_tokens ?? 0);

const sessionName = (name) => name.replace(/[^\w.-]/g, '_');

function costColumns(calls) {
  const costs = costByFamily(calls);
  const perFamily = MODEL_FAMILIES.map((family) => [family, round(costs[family] ?? 0)]);
  return {
    cost: round(sum(perFamily, ([, cost]) => cost)),
    ...Object.fromEntries(perFamily.map(([family, cost]) => ['cost_' + family, cost])),
    cost_as_opus: round(usageCost(calls.filter((call) => MODEL_FAMILIES.includes(call.family)).map((call) => call.usage), 'opus'))
  };
}

function ledgerRow(file, stat, { family, calls }, pricedCalls) {
  const isPriced = MODEL_FAMILIES.includes(family);
  const total = (field) => sum(calls, (call) => call.usage[field] ?? 0);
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

const sessionPath = (file) => (file.includes(SUBAGENT_DIR) ? file.split(SUBAGENT_DIR)[0] : file.replace(/\.jsonl$/, ''));

async function sessionRows(transcripts) {
  const rows = [];
  const pricedIds = new Set();
  for (const { file, stat } of transcripts.toSorted((a, b) => (a.file < b.file ? -1 : 1))) {
    try {
      const scan = await scanTranscript(file);
      const pricedCalls = scan.calls.filter((call) => !call.isForked && !pricedIds.has(call.id));
      for (const call of pricedCalls) pricedIds.add(call.id);
      rows.push(ledgerRow(file, stat, scan, pricedCalls));
    } catch {}
  }
  return rows;
}

async function changedRows(transcripts, known) {
  const isChanged = ({ file, stat }) => {
    const row = known.get(keyOf(file));
    return row?.mtime_ms !== Math.trunc(stat.mtimeMs) || row.size !== stat.size;
  };
  const rows = [];
  for (const session of Map.groupBy(transcripts, ({ file }) => sessionPath(file)).values()) {
    if (session.some(isChanged)) rows.push(...(await sessionRows(session)));
  }
  return rows;
}

const byKey = (rows) => new Map(rows.map((row) => [row.key, row]));

export async function refreshLedger() {
  const transcripts = recentTranscripts();
  const recentKeys = new Set(transcripts.map(({ file }) => keyOf(file)));
  const changed = await changedRows(transcripts, byKey(readLedger()));
  return withLock(LEDGER_PATH, () => {
    const rows = [...new Map([...byKey(readLedger()), ...byKey(changed)]).values()].filter((row) => recentKeys.has(row.key));
    writeAtomic(LEDGER_PATH, ledgerText(rows));
    return rows;
  });
}

const mainSessions = (rows) => Math.max(1, rows.filter((row) => row.kind === 'main').length);

function ttlFinding({ rows }) {
  const net = sum(rows, (row) => row.ttl_net_usd);
  if (net / mainSessions(rows) < MIN_TTL_GAIN_USD) return [];
  const breaks = sum(rows, (row) => row.ttl_breaks);
  return [{ kind: 'cache-ttl', message: 'set promptCacheTtl and subagentPromptCacheTtl to "1h" (' + breaks + ' idle cache rewrites)' }];
}

function effortFinding({ effortLevel }) {
  if (!effortLevel) return [];
  return [{ kind: 'effort-env', message: 'unset CLAUDE_CODE_EFFORT_LEVEL=' + effortLevel + ', it overrides the effort bossy picks' }];
}

function claudeMdFinding({ bloated }) {
  if (bloated.length === 0) return [];
  const files = bloated.map(({ label, lines }) => label + ' has ' + lines + ' lines').join(', ');
  return [{ kind: 'claude-md', message: files + ': move rarely needed parts into skills or rules' }];
}

function replyFinding({ rows }) {
  const replies = rows.filter((row) => row.kind === 'subagent' && row.last_output > REPLY_BUDGET_TOKENS);
  const over = sum(replies, (row) => row.last_output - REPLY_BUDGET_TOKENS);
  if (over / mainSessions(rows) < MIN_WASTED_TOKENS) return [];
  const largest = tokenText(Math.max(...replies.map((row) => row.last_output)));
  return [{ kind: 'subagent-replies', message: 'give each subagent call a reply budget (' + replies.length + ' replies over ' + tokenText(REPLY_BUDGET_TOKENS) + ' tokens, largest ' + largest + ')' }];
}

function lineCount(file) {
  if (!fs.existsSync(file)) return 0;
  const text = fs.readFileSync(file, 'utf8');
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function setupOf(cwd) {
  const files = new Set([path.join(CLAUDE_HOME, 'CLAUDE.md'), path.join(cwd, 'CLAUDE.md'), path.join(cwd, '.claude', 'CLAUDE.md')]);
  const bloated = [...files].map((file) => ({ label: file.replace(os.homedir(), '~'), lines: lineCount(file) })).filter(({ lines }) => lines > CLAUDE_MD_LINES);
  return { effortLevel: process.env.CLAUDE_CODE_EFFORT_LEVEL, bloated };
}

const FINDINGS = [ttlFinding, effortFinding, claudeMdFinding, replyFinding];

export function auditFindings(rows, cwd) {
  const audit = { rows, ...setupOf(cwd) };
  return FINDINGS.flatMap((finding) => finding(audit));
}
