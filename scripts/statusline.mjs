import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { lineState, modeFor } from './lib/mode.mjs';
import { cents, totalOf } from './lib/session-facts.mjs';
import { costByFamily, readMessages } from './lib/usage.mjs';

const BADGES = { full: ['[BOSSY]', 32], lite: ['[BOSSY lite]', 33] };
const COST_COLOR = 245;

function readInput() {
  const { session_id: sessionId, transcript_path: transcriptPath } = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (!sessionId || !transcriptPath) throw new Error('statusline: stdin needs session_id and transcript_path');
  return { sessionId, transcriptPath };
}

function readEntries(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return [];
  }
  return text.split('\n').flatMap((line) => {
    try {
      const entry = JSON.parse(line);
      return entry && typeof entry === 'object' ? [entry] : [];
    } catch {
      return [];
    }
  });
}

function subagentFiles(transcriptPath) {
  const directory = path.join(transcriptPath.replace(/\.jsonl$/, ''), 'subagents');
  try {
    return fs.readdirSync(directory).filter((name) => name.endsWith('.jsonl')).sort().map((name) => path.join(directory, name));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return [];
  }
}

function isRealPrompt({ type, isMeta, isCompactSummary, origin, message }) {
  if (type !== 'user' || isMeta || isCompactSummary) return false;
  if (origin?.kind !== undefined && origin.kind !== 'human') return false;
  const content = message?.content;
  if (typeof content === 'string') return true;
  return Array.isArray(content) && content.some((block) => block?.type === 'text') && !content.some((block) => block?.type === 'tool_result');
}

function readCosts(transcriptPath) {
  const main = readEntries(transcriptPath);
  const messages = readMessages([...main, ...subagentFiles(transcriptPath).flatMap(readEntries)]);
  const newest = (times) => times.filter(Number.isFinite).reduce((latest, ts) => Math.max(latest, ts), -Infinity);
  const newestReply = newest(messages.map(({ ts }) => ts));
  const lastPrompt = newest(main.filter(isRealPrompt).map(({ timestamp }) => Date.parse(timestamp)).filter((ts) => ts < newestReply));
  const cost = (list) => totalOf(costByFamily(list));
  return { session: cost(messages), turn: cost(messages.filter(({ ts }) => ts > lastPrompt)) };
}

const { sessionId, transcriptPath } = readInput();
const badge = BADGES[modeFor(sessionId)];
const isColored = !process.env.NO_COLOR;
if (badge && lineState() !== 'off') {
  const [text, color] = badge;
  const { session, turn } = readCosts(transcriptPath);
  const costs = `${cents(session)} · last turn ${cents(turn)}`;
  const line = isColored ? `\x1b[${color}m${text}\x1b[0m \x1b[38;5;${COST_COLOR}m${costs}\x1b[0m` : `${text} ${costs}`;
  process.stdout.write(line + '\n');
}
