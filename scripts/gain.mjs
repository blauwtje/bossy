import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { contextWeightLines } from './lib/context-weight.mjs';
import { auditFindings, refreshLedger } from './lib/session-audit.mjs';
import { agentsText, amount, shareText, shares } from './lib/session-facts.mjs';
import { MODEL_FAMILIES } from './lib/usage.mjs';

const ORCHESTRATOR_MEMORY = path.join(os.homedir(), '.claude/agent-memory/orchestrator');
const TELEMETRY_PATH = process.env.BOSSY_TELEMETRY || path.join(ORCHESTRATOR_MEMORY, 'telemetry.jsonl');
const OUTCOMES_PATH = process.env.BOSSY_ROUTE_MEMORY || path.join(ORCHESTRATOR_MEMORY, 'outcomes.jsonl');
const FIX_LIMIT = 3;
const RECENT_LIMIT = 10;
const BENCH_URL = 'https://github.com/blauwtje/bossy/blob/main/evals-cost/RESULTS.md';
const ALL_OPUS_NOTE = 'All-Opus: the same tokens repriced at Opus list price, an estimate and not a measurement. An Opus-only session would have used other tokens and no subagents, so the real difference can be smaller or reverse.';
const TOKEN_PARTS = [['cache write', 'cache_write'], ['cache read', 'cache_read'], ['input', 'input'], ['output', 'output']];

const sum = (items, read) => items.reduce((total, item) => total + read(item), 0);
const tokenText = (number) => number.toLocaleString('en-US');

function parsedLine(line) {
  try {
    const entry = JSON.parse(line);
    return entry !== null && typeof entry === 'object' ? [entry] : [];
  } catch {
    return [];
  }
}

const jsonLines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').flatMap(parsedLine) : []);

function sessionLines(rows) {
  if (rows.length === 0) return ['No sessions measured yet.'];
  const mainCount = rows.filter((row) => row.kind === 'main').length;
  const dates = rows.map((row) => row.date).sort();
  const parts = TOKEN_PARTS.map(([label, column]) => [label, sum(rows, (row) => row[column])]);
  const allTokens = Math.max(1, sum(parts, ([, tokens]) => tokens));
  return [
    'Sessions: ' + mainCount + ' main, ' + (rows.length - mainCount) + ' subagent transcripts, ' + dates[0] + ' to ' + dates.at(-1),
    'Spend at API list prices: $' + sum(rows, (row) => row.cost).toFixed(2),
    'Tokens: ' + parts.map(([label, tokens]) => label + ' ' + tokenText(tokens) + ' (' + Math.round((tokens * 100) / allTokens) + '%)').join(', ')
  ];
}

function allOpusText(difference) {
  return '$' + Math.abs(difference).toFixed(2) + (difference >= 0 ? ' less' : ' more') + ' than all-Opus';
}

function factText(rows) {
  const costs = Object.fromEntries(MODEL_FAMILIES.map((family) => [family, sum(rows, (row) => row['cost_' + family])]));
  const total = sum(Object.values(costs), (cost) => cost);
  return [amount(total), ...shares(costs).map(shareText), agentsText(sum(rows, (row) => row.opus_agents)), allOpusText(sum(rows, (row) => row.cost_as_opus) - total)].join(' · ');
}

const newestOf = (rows) => rows.reduce((newest, row) => (row.mtime_ms > newest.mtime_ms ? row : newest));

function recentSessionLines(rows) {
  const sessions = new Map();
  for (const row of rows) sessions.set(row.parent, [...(sessions.get(row.parent) ?? []), row]);
  return [...sessions]
    .map(([parent, group]) => ({ parent, group, newest: newestOf(group) }))
    .sort((a, b) => b.newest.mtime_ms - a.newest.mtime_ms)
    .slice(0, RECENT_LIMIT)
    .map(({ parent, group, newest }) => newest.date + ' ' + parent.slice(0, 8) + ' ' + factText(group));
}

function factLines(rows) {
  if (rows.length === 0) return [];
  return ['Facts (30 days): ' + factText(rows), 'Recent sessions:', ...recentSessionLines(rows), ALL_OPUS_NOTE, 'Bench: ' + BENCH_URL];
}

function subagentLine(runs) {
  if (runs.length === 0) return 'Subagent runs: none logged.';
  const largest = Math.max(0, ...runs.map((run) => Number(run.max_reply_tokens) || 0));
  return 'Subagent runs: ' + runs.length + ' logged, largest single reply ' + tokenText(largest) + ' tokens';
}

function routeLine(outcomes) {
  if (outcomes.length === 0) return 'Routed tasks: none logged.';
  const counts = new Map();
  for (const { outcome } of outcomes) counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
  return 'Routed tasks: ' + outcomes.length + ' (' + [...counts].map(([outcome, count]) => count + ' ' + outcome).join(', ') + ')';
}

function fixLines(findings) {
  if (findings.length === 0) return ['Setup fixes: none found.'];
  return ['Setup fixes:', ...findings.slice(0, FIX_LIMIT).map((finding, index) => index + 1 + '. ' + finding.message)];
}

const rows = await refreshLedger();
const report = [
  'bossy gain: measured from your local Claude Code transcripts and bossy logs.',
  ...sessionLines(rows),
  ...factLines(rows),
  subagentLine(jsonLines(TELEMETRY_PATH)),
  routeLine(jsonLines(OUTCOMES_PATH)),
  ...fixLines(auditFindings(rows, process.cwd())),
  ...contextWeightLines({ home: process.env.BOSSY_HOME || os.homedir(), cwd: process.cwd() })
];
process.stdout.write(report.join('\n') + '\n');
