import fs from 'node:fs';
import process from 'node:process';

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

export function runHook(handle) {
  const event = readEvent();
  if (event === null) return;
  try {
    const result = handle(event);
    if (!result) return;
    if (result.json !== undefined) fs.writeSync(1, JSON.stringify(result.json));
    if (result.stderr !== undefined) fs.writeSync(2, result.stderr);
    process.exitCode = result.exitCode ?? 0;
  } catch {
    process.exitCode = 0;
  }
}
