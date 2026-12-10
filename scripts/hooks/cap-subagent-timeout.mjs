import { runHook } from '../lib/hook-io.mjs';

const CAP_MS = 120000;

function cappedInput(event) {
  if (event.tool_name !== 'Bash' || typeof event.agent_id !== 'string') return null;
  const input = event.tool_input;
  if (input === null || typeof input !== 'object' || input.run_in_background === true) return null;
  if (!(Number(input.timeout) > CAP_MS)) return null;
  return { ...input, timeout: CAP_MS };
}

runHook((event) => {
  const updatedInput = cappedInput(event);
  return updatedInput === null ? null : { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput } } };
});
