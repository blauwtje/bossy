import { runHook } from '../lib/hook-io.mjs';
import { modeFor } from '../lib/mode.mjs';
import { trimmedInput } from '../lib/trim-command.mjs';
import { guardAgent } from './agent-guard.mjs';
import { capTimeout } from './cap-subagent-timeout.mjs';

function bashResult(event, mode) {
  const capped = capTimeout(event);
  if (mode !== 'full') return capped;
  const trimmed = trimmedInput(capped?.json.hookSpecificOutput.updatedInput ?? event.tool_input);
  return trimmed === null ? capped : { json: { hookSpecificOutput: { ...capped?.json.hookSpecificOutput, hookEventName: 'PreToolUse', updatedInput: trimmed } } };
}

runHook((event) => {
  const mode = modeFor(event.session_id);
  if (mode === 'off') return null;
  if (event.tool_name === 'Bash') return bashResult(event, mode);
  if (event.tool_name === 'Agent') return guardAgent(event, { advise: mode === 'full' });
  return null;
});
