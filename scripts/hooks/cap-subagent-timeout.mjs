import fs from 'node:fs';
import process from 'node:process';

const CAP_MS = 120000;

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return null;
  }
}

function cappedInput(event) {
  if (event === null || typeof event !== 'object') return null;
  if (event.tool_name !== 'Bash' || typeof event.agent_id !== 'string') return null;
  const input = event.tool_input;
  if (input === null || typeof input !== 'object' || input.run_in_background === true) return null;
  if (!(Number(input.timeout) > CAP_MS)) return null;
  return { ...input, timeout: CAP_MS };
}

const updatedInput = cappedInput(readInput());
if (updatedInput !== null) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput } }));
}
