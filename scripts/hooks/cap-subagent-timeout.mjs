import { DEFAULT_TIMEOUT_MS } from '../lib/trim-command.mjs';

const CAP_MS = 120000;

function cappedInput(event) {
  if (event.tool_name !== 'Bash' || typeof event.agent_id !== 'string') return null;
  const input = event.tool_input;
  if (input === null || typeof input !== 'object' || input.run_in_background === true) return null;
  if ((Number(input.timeout) || DEFAULT_TIMEOUT_MS) <= CAP_MS) return null;
  return { ...input, timeout: CAP_MS };
}

export function capTimeout(event) {
  const updatedInput = cappedInput(event);
  return updatedInput === null ? null : { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput } } };
}
