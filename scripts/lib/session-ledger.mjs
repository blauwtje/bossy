import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { keyOf, withLock, writeAtomic } from './state-files.mjs';
import { sessionPath, sessionRows } from './transcript-usage.mjs';
import { MODEL_FAMILIES, PRICE_DATA } from './usage.mjs';

const BOSSY_DIR = path.join(os.homedir(), '.claude', 'bossy');
const LEDGER_PATH = process.env.BOSSY_LEDGER_PATH || path.join(BOSSY_DIR, 'ledger.csv');
export const CLAUDE_HOME = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const PROJECTS = path.join(CLAUDE_HOME, 'projects');
const DAY_MS = 24 * 60 * 60 * 1000;
const SCAN_WINDOW_MS = 30 * DAY_MS;
const TEXT_COLUMNS = ['key', 'session', 'kind', 'date', 'model', 'parent'];
const COLUMNS = ['key', 'session', 'kind', 'mtime_ms', 'size', 'date', 'model', 'turns', 'input', 'cache_write', 'cache_read', 'output', 'cost', 'ttl_breaks', 'ttl_rewrite_tokens', 'ttl_net_usd', 'last_output', 'parent', ...MODEL_FAMILIES.map((family) => 'cost_' + family), 'opus_agents', 'cost_as_opus'];
const HEADER = [...COLUMNS, 'prices_' + keyOf(PRICE_DATA).slice(0, 8)].join(',');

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
