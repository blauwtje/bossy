import fs from 'node:fs';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { runHook } from '../lib/hook-io.mjs';
import { keyOf, stateDir } from '../lib/state-files.mjs';
import path from 'node:path';
import process from 'node:process';

const BURST_MS = 5000;
const OPEN_MODELS = new Set(['fable']);
const OPEN_EFFORTS = new Set(['max']);
const ROUTE_HINT = 'pass model and effort from the ## Route table.';

function pairAdvice(agent, model, effort) {
  if (!model) return agent + ' call has no model; ' + ROUTE_HINT;
  if (!effort) return agent + ' call has no effort; ' + ROUTE_HINT;
  if (OPEN_MODELS.has(model) || OPEN_EFFORTS.has(effort)) return null;
  const efforts = ROUTE_EFFORTS_BY_MODEL[model];
  if (efforts?.includes(effort)) return null;
  const rule = efforts ? model + ' takes ' + efforts.join(', ') : 'models are ' + Object.keys(ROUTE_EFFORTS_BY_MODEL).join(', ');
  return agent + ' call runs ' + model + ' at ' + effort + ', which is not a route pair; ' + rule + '.';
}

function advice(call) {
  const agent = call.subagent_type;
  const lines = [pairAdvice(agent, call.model, call.effort)];
  if (!/Reply:/.test(String(call.prompt ?? ''))) lines.push(agent + ' brief has no **Reply:** line; give the reply file and at most 2,000 tokens.');
  return lines.filter(Boolean).map((line) => 'agent-guard: ' + line);
}

function claimBurst(sessionId) {
  const stamp = path.join(stateDir(), 'agent-guard-' + keyOf(sessionId) + '.stamp');
  try {
    fs.writeFileSync(stamp, '', { flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  if (Date.now() - fs.statSync(stamp).mtimeMs <= BURST_MS) return false;
  const stale = stamp + '.' + process.pid;
  fs.renameSync(stamp, stale);
  fs.rmSync(stale, { force: true });
  return claimBurst(sessionId);
}

runHook((event) => {
  const call = event.tool_input;
  if (call === null || typeof call !== 'object' || !String(call.subagent_type ?? '').startsWith('bossy:')) return null;
  const lines = advice(call);
  if (lines.length === 0 || !claimBurst(String(event.session_id ?? ''))) return null;
  return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: lines.join('\n') } }, fingerprint: String(Date.now()) };
});
