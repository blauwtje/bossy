import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { contextSummary, contextWeightLines } from './lib/context-weight.mjs';
import { TASK_OUTCOMES } from './lib/route-table.mjs';
import { auditFindings, refreshLedger } from './lib/session-audit.mjs';
import { amount, cents, shareText, shares, totalOf } from './lib/session-facts.mjs';
import { MODEL_FAMILIES } from './lib/usage.mjs';

const ORCHESTRATOR_MEMORY = path.join(os.homedir(), '.claude/agent-memory/orchestrator');
const TELEMETRY_PATH = process.env.BOSSY_TELEMETRY || path.join(ORCHESTRATOR_MEMORY, 'telemetry.jsonl');
const OUTCOMES_PATH = process.env.BOSSY_ROUTE_MEMORY || path.join(ORCHESTRATOR_MEMORY, 'outcomes.jsonl');
const FIX_LIMIT = 3;
const RECENT_LIMIT = 3;
const BAR_CELLS = 20;
const LABEL_WIDTH = 12;
const MORE_LINE = 'More: /bossy:gain --details';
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

const bar = (percent) => {
  const filled = Math.min(BAR_CELLS, Math.round(percent / 5));
  return '█'.repeat(filled) + '·'.repeat(BAR_CELLS - filled);
};
const thousands = (text) => text.replace(/\B(?=(\d{3})+\.)/g, ',');
const block = (label, lines) => lines.map((line, index) => ('  ' + (index === 0 ? label : '').padEnd(LABEL_WIDTH) + line).trimEnd());
const costsOf = (rows) => Object.fromEntries(MODEL_FAMILIES.map((family) => [family, sum(rows, (row) => row['cost_' + family])]));
const sharesText = (costs) => shares(costs).map(shareText).join(' · ');

function differenceText(difference, show) {
  const shown = show(Math.abs(difference));
  if (shown === show(0)) return '';
  return (difference > 0 ? '▼ ' : '▲ ') + shown;
}

function spendLines(rows) {
  const total = totalOf(costsOf(rows));
  const allOpus = sum(rows, (row) => row.cost_as_opus);
  const percent = Math.round((total * 100) / allOpus);
  const difference = allOpus - total;
  const wholeDollars = (cost) => '$' + Math.round(cost).toLocaleString('en-US');
  const spend = block('Spend', [thousands(amount(total))]);
  if (allOpus === 0) return spend;
  return [
    ...spend,
    ...block('vs all-Opus', [bar(percent) + '  ' + (percent + '%').padStart(4) + '   ' + differenceText(difference, wholeDollars) + '  (estimate)'])
  ];
}

function modelLines(rows) {
  return block('Models', shares(costsOf(rows)).map(({ family, percent }) => family[0].toUpperCase() + family.slice(1).padEnd(7) + bar(percent) + '  ' + (percent + '%').padStart(4)));
}

function taskLines(entries) {
  const outcomes = entries.filter(({ outcome }) => TASK_OUTCOMES.includes(outcome));
  if (outcomes.length === 0) return block('Tasks', ['none logged']);
  const counts = new Map();
  for (const { outcome } of outcomes) counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
  const passed = counts.get('pass') ?? 0;
  const percent = Math.round((passed * 100) / outcomes.length);
  const fails = [...counts].filter(([outcome]) => outcome !== 'pass').sort((a, b) => b[1] - a[1]).map(([outcome, count]) => count + ' ' + outcome.replace(/-fail$/, ''));
  return [
    ...block('Tasks', [bar(percent) + '  ' + percent + '% pass  (' + passed + ' of ' + outcomes.length + ')']),
    ...(fails.length > 0 ? block('', ['fails: ' + fails.join(' · ')]) : [])
  ];
}

const newestOf = (rows) => rows.reduce((newest, row) => (row.mtime_ms > newest.mtime_ms ? row : newest));

function recentSessionLines(rows) {
  const sessions = new Map();
  for (const row of rows) sessions.set(row.parent, [...(sessions.get(row.parent) ?? []), row]);
  const recent = [...sessions.values()]
    .map((group) => ({ group, newest: newestOf(group) }))
    .sort((a, b) => b.newest.mtime_ms - a.newest.mtime_ms)
    .slice(0, RECENT_LIMIT)
    .map(({ group, newest }) => {
      const costs = costsOf(group);
      return [newest.date.slice(5), thousands(cents(totalOf(costs))), sharesText(costs), differenceText(sum(group, (row) => row.cost_as_opus) - totalOf(costs), (cost) => thousands(cents(cost)))];
    });
  const widths = [1, 2].map((column) => Math.max(...recent.map((session) => session[column].length)));
  return block('Last ' + RECENT_LIMIT, recent.map(([date, cost, models, difference]) => (date + '  ' + cost.padEnd(widths[0]) + '  ' + models.padEnd(widths[1]) + ' ' + difference).trimEnd()));
}

function fixLines(findings) {
  if (findings.length === 0) return block('Setup', ['no fixes']);
  return block('Setup', findings.slice(0, FIX_LIMIT).map((finding, index) => index + 1 + '. ' + finding.message));
}

function cardLines(rows, outcomes, findings, context) {
  if (rows.length === 0) return ['No sessions measured yet.'];
  const mainCount = rows.filter((row) => row.kind === 'main').length;
  return [
    '  bossy gain          30 days · ' + mainCount + ' sessions · ' + (rows.length - mainCount) + ' subagents',
    '',
    ...spendLines(rows),
    '',
    ...modelLines(rows),
    '',
    ...taskLines(outcomes),
    '',
    ...recentSessionLines(rows),
    '',
    ...fixLines(findings),
    ...block('Context', [context])
  ];
}

function tokenLine(rows) {
  const parts = TOKEN_PARTS.map(([label, column]) => [label, sum(rows, (row) => row[column])]);
  const allTokens = Math.max(1, sum(parts, ([, tokens]) => tokens));
  return 'Tokens: ' + parts.map(([label, tokens]) => label + ' ' + tokenText(tokens) + ' (' + Math.round((tokens * 100) / allTokens) + '%)').join(', ');
}

function subagentLine(runs) {
  if (runs.length === 0) return 'Subagent runs: none logged.';
  const largest = Math.max(0, ...runs.map((run) => Number(run.max_reply_tokens) || 0));
  return 'Subagent runs: ' + runs.length + ' logged, largest single reply ' + tokenText(largest) + ' tokens';
}

function detailLines(rows, home) {
  return [
    ...(rows.length > 0 ? [tokenLine(rows)] : []),
    subagentLine(jsonLines(TELEMETRY_PATH)),
    ...(rows.length > 0 ? [ALL_OPUS_NOTE, 'Bench: ' + BENCH_URL] : []),
    ...contextWeightLines({ home, cwd: process.cwd() })
  ];
}

const rows = await refreshLedger();
const home = process.env.BOSSY_HOME || os.homedir();
const card = cardLines(rows, jsonLines(OUTCOMES_PATH), auditFindings(rows, process.cwd()), contextSummary({ home, cwd: process.cwd() }));
const report = process.argv.includes('--details') ? [...card, '', ...detailLines(rows, home)] : [...card, '', '  ' + MORE_LINE];
process.stdout.write(report.join('\n') + '\n');
