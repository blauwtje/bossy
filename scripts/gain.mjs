import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { contextWeightLines } from './lib/context-weight.mjs';
import { auditFindings, LEDGER_PATH, readLedger, refreshLedger } from './lib/session-audit.mjs';

const ORCHESTRATOR_MEMORY = path.join(os.homedir(), '.claude/agent-memory/orchestrator');
const TELEMETRY_PATH = process.env.BOSSY_TELEMETRY || path.join(ORCHESTRATOR_MEMORY, 'telemetry.jsonl');
const OUTCOMES_PATH = process.env.BOSSY_ROUTE_MEMORY || path.join(ORCHESTRATOR_MEMORY, 'outcomes.jsonl');
const FIX_LIMIT = 3;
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

const rows = fs.existsSync(LEDGER_PATH) ? readLedger() : await refreshLedger();
const report = [
  'bossy gain: measured from your local Claude Code transcripts and bossy logs.',
  ...sessionLines(rows),
  subagentLine(jsonLines(TELEMETRY_PATH)),
  routeLine(jsonLines(OUTCOMES_PATH)),
  ...fixLines(auditFindings(rows, process.cwd())),
  ...contextWeightLines({ home: process.env.BOSSY_HOME || os.homedir(), cwd: process.cwd() })
];
process.stdout.write(report.join('\n') + '\n');
