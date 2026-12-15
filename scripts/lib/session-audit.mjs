import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { sumOf, tokenText } from './session-facts.mjs';
import { CLAUDE_HOME } from './session-ledger.mjs';

const MIN_TTL_GAIN_USD = 0.1;
const REPLY_BUDGET_TOKENS = 2000;
const MIN_WASTED_TOKENS = 10000;
const CLAUDE_MD_LINES = 200;

const mainSessions = (rows) => Math.max(1, rows.filter((row) => row.kind === 'main').length);

function ttlFinding({ rows }) {
  const net = sumOf(rows, (row) => row.ttl_net_usd);
  if (net / mainSessions(rows) < MIN_TTL_GAIN_USD) return [];
  const breaks = sumOf(rows, (row) => row.ttl_breaks);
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
  const over = sumOf(replies, (row) => row.last_output - REPLY_BUDGET_TOKENS);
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
