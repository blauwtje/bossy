import fs from 'node:fs';
import process from 'node:process';
import { keyOf, sessionStateFile, withLock, writeAtomic } from './state-files.mjs';

const BOM = String.fromCharCode(0xfeff);

function readEvent() {
  try {
    const text = fs.readFileSync(0, 'utf8');
    const raw = (text.startsWith(BOM) ? text.slice(1) : text).trim();
    const event = raw ? JSON.parse(raw) : null;
    return event !== null && typeof event === 'object' && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

const SHOWN_FILE = 'hook-shown';

function messagesOf(result) {
  const output = result.json?.hookSpecificOutput;
  return [
    { part: 'stderr', text: result.stderr },
    { part: 'additionalContext', text: output?.additionalContext },
    { part: 'systemMessage', text: result.json?.systemMessage }
  ].filter(({ text }) => typeof text === 'string' && text !== '');
}

function withoutParts(result, dropped) {
  const next = { ...result };
  if (dropped.has('stderr')) {
    delete next.stderr;
    next.exitCode = 0;
  }
  if (next.json === undefined || !(dropped.has('additionalContext') || dropped.has('systemMessage'))) return next;
  const json = { ...next.json };
  if (dropped.has('systemMessage')) delete json.systemMessage;
  if (dropped.has('additionalContext')) {
    const { additionalContext, ...output } = json.hookSpecificOutput;
    if (Object.keys(output).some((name) => name !== 'hookEventName')) json.hookSpecificOutput = output;
    else delete json.hookSpecificOutput;
  }
  if (Object.keys(json).length > 0) next.json = json;
  else delete next.json;
  return next;
}

function dropShownMessages(event, result) {
  if (typeof event.session_id !== 'string' || event.session_id === '' || event.hook_event_name === 'SessionStart') return result;
  const keyFor = ({ text }) => keyOf([event.session_id, event.transcript_path, event.hook_event_name, text, result.fingerprint].join('\0'));
  const file = sessionStateFile(SHOWN_FILE, event.session_id);
  return withLock(file, () => {
    const shown = new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
    const messages = messagesOf(result);
    const dropped = new Set(messages.filter((message) => shown.has(keyFor(message))).map(({ part }) => part));
    if (dropped.size < messages.length) writeAtomic(file, JSON.stringify([...shown, ...messages.map(keyFor)]));
    return withoutParts(result, dropped);
  });
}

function dedupe(event, result) {
  try {
    return dropShownMessages(event, result);
  } catch {
    return result;
  }
}

export function runHook(handle) {
  const event = readEvent();
  if (event === null) return;
  try {
    const handled = handle(event);
    if (!handled) return;
    const result = dedupe(event, handled);
    if (result.json !== undefined) fs.writeSync(1, JSON.stringify(result.json));
    if (result.stderr !== undefined) fs.writeSync(2, result.stderr);
    process.exitCode = result.exitCode ?? 0;
  } catch {
    process.exitCode = 0;
  }
}
