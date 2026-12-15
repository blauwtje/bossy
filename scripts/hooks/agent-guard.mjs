import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { repoOf } from '#git';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { resolveRun } from '../lib/agent-run.mjs';
import { familyOf, isBelow } from '../lib/models.mjs';
import { planTasks } from '../lib/plan-tasks.mjs';
import { clearLastRoute, isLiveUserFloor, lastPick, lastRoute, OUTCOMES_LOG, readOutcomes, recordLaunch, workNameOf } from '../lib/route-state.mjs';
import { agentOfKind, JUDGMENT_FLOOR } from '../lib/route-table.mjs';
import { keyOf, stateDir } from '../lib/state-files.mjs';
import { textOf, workOf } from '../lib/work-kind.mjs';

const BURST_MS = 5000;
const OPEN_MODELS = new Set(['fable']);
const OPEN_EFFORTS = new Set(['max']);
const ROUTE_HINT = 'pass the model and effort that bossy route (build, diagnose), bossy diff-scope (reviewer) or bossy route-memory pick (other kinds) gives.';
const BUILD_CAPABLE = new Set(['sonnet', 'opus', 'fable']);
const BUILD_FLOOR = 'sonnet/low';
const ROUTE_MAX_AGE_MS = 30 * 60000;
const runsOf = (call, run) => (call.subagent_type || 'general-purpose') + ' would run ' + run.model + (run.effort ? '/' + run.effort : '');

function meetsJudgmentFloor(run) {
  const family = familyOf(run.model);
  return family === 'fable' || (family === 'opus' && run.effort !== 'low');
}

function structuralDenial(call, run, isRouted) {
  if (!run.model) return null;
  const type = String(call.subagent_type ?? '');
  if (type === 'bossy:builder' && !BUILD_CAPABLE.has(familyOf(run.model)) && !isRouted) return 'agent-guard: ' + runsOf(call, run) + ', below the build floor ' + BUILD_FLOOR + '. Relaunch with sonnet or higher.';
  if ((type === 'bossy:checker' || type === 'Plan') && !meetsJudgmentFloor(run)) return 'agent-guard: ' + runsOf(call, run) + ', below the judgment floor ' + JUDGMENT_FLOOR + '. Relaunch with ' + JUDGMENT_FLOOR + ' or higher.';
  return null;
}

function planFloorDenial(call, run, tasks) {
  if (!run.model || call.subagent_type !== 'bossy:builder') return null;
  const floor = tasks.map((task) => task.floor).find((entry) => entry && isBelow(run, entry));
  if (!floor) return null;
  const pair = floor.model + (floor.effort ? '/' + floor.effort : '');
  return 'agent-guard: ' + runsOf(call, run) + ', below the plan task Model field ' + pair + '. Relaunch with ' + pair + ' or higher.';
}

function floorAdvice(call, run, work, isRouted) {
  if (!work || !run.model) return null;
  const cue = ' ("' + work.cue.slice(0, 80) + '")';
  if (work.kind === 'judgment') {
    if (meetsJudgmentFloor(run)) return null;
    return 'agent-guard: ' + runsOf(call, run) + ' on likely judgment work' + cue + ', below the judgment floor ' + JUDGMENT_FLOOR + '. If so, relaunch with ' + JUDGMENT_FLOOR + ' or higher.';
  }
  if (BUILD_CAPABLE.has(familyOf(run.model)) || isRouted) return null;
  return 'agent-guard: ' + runsOf(call, run) + ' on likely build work' + cue + ', below the build floor ' + BUILD_FLOOR + '. If so, relaunch with sonnet or higher.';
}

function outcomesOrNone() {
  try {
    return readOutcomes();
  } catch {
    return [];
  }
}

function userFloors(agent, work, pick) {
  const pickScope = agent.startsWith('bossy:') && pick?.kind && pick?.domain ? pick : null;
  const inPickScope = (entry) => pickScope && agentOfKind(entry.kind) === agent && entry.kind === pickScope.kind && entry.domain === pickScope.domain;
  return outcomesOrNone().filter((entry) => isLiveUserFloor(entry) && familyOf(entry.model) && ((entry.agent === agent && entry.work === work) || inPickScope(entry)));
}

function userFloorCheck(call, run, cwd) {
  if (!run.model) return null;
  const agent = call.subagent_type || 'general-purpose';
  const work = workNameOf(call.description);
  let repo;
  const inRepo = (entry) => typeof entry.repo !== 'string' || entry.repo === (repo ??= repoOf(cwd));
  const floors = userFloors(agent, work, lastPick(cwd)).filter((entry) => isBelow(run, entry) && inRepo(entry));
  if (floors.length === 0) return null;
  const sameTask = (entry) => typeof entry.description === 'string' && typeof entry.repo === 'string' && entry.description === String(call.description ?? '') && entry.repo === (repo ??= repoOf(cwd));
  const isHard = (entry) => Boolean(entry.kind) || !agent.startsWith('bossy:') || sameTask(entry);
  const floor = floors.find(isHard) ?? floors[0];
  const pair = floor.model + (floor.effort ? '/' + floor.effort : '');
  const scope = floor.kind ? '"' + floor.kind + '" in ' + floor.domain : '"' + work + '" work';
  const text = 'agent-guard: ' + agent + ' would run ' + run.model + (run.effort ? '/' + run.effort : '') + ' on ' + scope + ', below the user floor ' + pair + ' set ' + floor.date + ' in ' + OUTCOMES_LOG;
  if (isHard(floor)) return { deny: text + '. Relaunch with ' + pair + ' or higher.' };
  return { advice: text + ' for "' + (floor.description ?? floor.work) + '". If it is the same work, relaunch with ' + pair + ' or higher.' };
}

function isFreshHaikuRoute(route) {
  const age = Date.now() - Date.parse(route?.at);
  return route?.model === 'haiku' && age >= 0 && age <= ROUTE_MAX_AGE_MS;
}

const isRoutedHaiku = (call, run, cwd) => call.subagent_type === 'bossy:builder' && familyOf(run.model) === 'haiku' && isFreshHaikuRoute(lastRoute(cwd));

function rememberLaunch(event, call, run, cwd) {
  try {
    recordLaunch(event.session_id, { at: new Date().toISOString(), subagent_type: call.subagent_type ?? null, model: run.model ?? null, effort: run.effort ?? null, description: call.description ?? null, pick: lastPick(cwd) });
  } catch {}
}

function pairAdvice(agent, model, effort) {
  if (!model) return agent + ' call has no model; ' + ROUTE_HINT;
  if (!effort) return agent + ' call has no effort; ' + ROUTE_HINT;
  const family = familyOf(model) ?? model;
  if (OPEN_MODELS.has(family) || OPEN_EFFORTS.has(effort)) return null;
  const efforts = ROUTE_EFFORTS_BY_MODEL[family];
  if (efforts?.includes(effort)) return null;
  const rule = efforts ? family + ' takes ' + efforts.join(', ') : 'models are ' + Object.keys(ROUTE_EFFORTS_BY_MODEL).join(', ');
  return agent + ' call runs ' + family + ' at ' + effort + ', which is not a route pair; ' + rule + '.';
}

function advice(call, run) {
  const agent = call.subagent_type;
  const lines = [pairAdvice(agent, call.model, run.effort)];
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

export function guardAgent(event, { advise }) {
  const call = event.tool_input;
  if (call === null || typeof call !== 'object' || Array.isArray(call)) return null;
  const cwd = typeof event.cwd === 'string' && event.cwd ? event.cwd : process.cwd();
  const run = resolveRun(call, event, cwd);
  const tasks = planTasks(textOf(call), cwd);
  const userFloor = userFloorCheck(call, run, cwd);
  const planHaiku = call.subagent_type === 'bossy:builder' && familyOf(run.model) === 'haiku' && tasks.some((task) => task.haikuRule);
  const routedHaiku = isRoutedHaiku(call, run, cwd);
  const isRouted = routedHaiku || planHaiku;
  const reason = userFloor?.deny || structuralDenial(call, run, isRouted) || planFloorDenial(call, run, tasks);
  if (reason) return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } } };
  if (routedHaiku) clearLastRoute(cwd);
  rememberLaunch(event, call, run, cwd);
  if (!advise) return null;
  const routeLines = String(call.subagent_type ?? '').startsWith('bossy:') ? advice(call, run) : [];
  const shownRoute = routeLines.length > 0 && claimBurst(String(event.session_id ?? '')) ? routeLines : [];
  const lines = [userFloor?.advice, floorAdvice(call, run, workOf(call, tasks), isRouted), ...shownRoute].filter(Boolean);
  if (lines.length === 0) return null;
  return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: lines.join('\n') } }, fingerprint: String(Date.now()) };
}
