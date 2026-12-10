import { runHook } from '../lib/hook-io.mjs';
import { gitText } from '../lib/git.mjs';
import { isProofCall } from '../lib/proof-command.mjs';
import { saveProofTree, worktreeTree } from '../lib/proof-tree.mjs';

const failed = (response) => response !== null && typeof response === 'object' && (response.is_error === true || response.interrupted === true || response.success === false);

runHook((event) => {
  const input = event.tool_input ?? {};
  if (typeof event.session_id !== 'string' || typeof event.tool_use_id !== 'string' || typeof event.cwd !== 'string') return null;
  if (failed(event.tool_response)) return null;
  const call = { command: input.command ?? input.code, isBash: event.tool_name === 'Bash', isBackground: input.run_in_background === true };
  if (typeof call.command !== 'string' || !isProofCall(call)) return null;
  const root = gitText(event.cwd, ['rev-parse', '--show-toplevel']);
  saveProofTree({ sessionId: event.session_id, agentId: event.agent_id, toolUseId: event.tool_use_id, root, tree: worktreeTree(root) });
  return null;
});
