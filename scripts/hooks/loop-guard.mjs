import fs from 'node:fs';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { sessionStateFile, writeAtomic } from '../lib/state-files.mjs';

const REPEAT_LIMIT = 2;
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);
const COMMAND_LIMIT = 120;
const FIRST_SCAN_BYTES = 65536;

function readState(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function readSince(transcriptPath, offset) {
  const size = fs.statSync(transcriptPath).size;
  const start = offset <= size ? offset : 0;
  const buffer = Buffer.alloc(size - start);
  const fd = fs.openSync(transcriptPath, 'r');
  try {
    fs.readSync(fd, buffer, 0, buffer.length, start);
  } finally {
    fs.closeSync(fd);
  }
  return { text: buffer.toString('utf8'), size };
}

function scanEdits(text, pendingIds) {
  const editIds = new Set(pendingIds);
  let isEdited = false;
  for (const line of text.split('\n')) {
    let content;
    try {
      content = JSON.parse(line)?.message?.content;
    } catch {
      continue;
    }
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'tool_use' && EDIT_TOOLS.has(block.name)) editIds.add(block.id);
      if (block?.type !== 'tool_result' || !editIds.delete(block.tool_use_id)) continue;
      isEdited ||= block.is_error !== true;
    }
  }
  return { isEdited, pendingIds: [...editIds] };
}

function failureOf(event) {
  if (event.tool_name !== 'Bash') return { key: event.tool_name + ' ' + JSON.stringify(event.tool_input ?? null), label: event.tool_name };
  const command = String(event.tool_input?.command ?? '').split(/\r?\n/)[0].slice(0, COMMAND_LIMIT);
  return { key: 'Bash ' + String(event.tool_input?.command ?? ''), label: 'Bash ' + String.fromCharCode(96) + command + String.fromCharCode(96) };
}

function nextState(previous, transcriptPath) {
  if (typeof transcriptPath !== 'string' || !fs.existsSync(transcriptPath)) return { offset: 0, counts: previous?.counts ?? {}, pendingIds: [] };
  const start = previous?.offset ?? Math.max(0, fs.statSync(transcriptPath).size - FIRST_SCAN_BYTES);
  const { text, size } = readSince(transcriptPath, start);
  const scan = scanEdits(text, previous?.pendingIds ?? []);
  return { offset: size, counts: previous === null || scan.isEdited ? {} : previous.counts, pendingIds: scan.pendingIds };
}

runHook((event) => {
  if (process.env.BOSSY_ALWAYS_ON === '0' || event.is_interrupt === true) return null;
  if (typeof event.session_id !== 'string' || typeof event.tool_name !== 'string') return null;
  const file = sessionStateFile('loop-guard', event.session_id);
  const state = nextState(readState(file), event.transcript_path);
  const failure = failureOf(event);
  const count = (state.counts[failure.key] ?? 0) + 1;
  writeAtomic(file, JSON.stringify({ ...state, counts: { ...state.counts, [failure.key]: count } }));
  if (count < REPEAT_LIMIT) return null;
  const context = 'loop-guard: ' + failure.label + ' failed ' + count + ' times in a row with no edit in between. Stop retrying it: read the error, change the cause or the approach, or report it as blocked.';
  return { json: { hookSpecificOutput: { hookEventName: 'PostToolUseFailure', additionalContext: context } } };
});
