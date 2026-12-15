import fs from 'node:fs';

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
    if (result) fs.writeSync(1, JSON.stringify(result.json));
  } catch {
    return;
  }
}
