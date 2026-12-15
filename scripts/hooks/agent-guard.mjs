import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { ROUTE_EFFORTS_BY_MODEL } from '#shared-values';
import { RULES, agentOfKind, repoOf } from '../lib/route-table.mjs';
import { keyOf, sessionStateFile, stateDir, withLock, writeAtomic } from '../lib/state-files.mjs';

const BURST_MS = 5000;
const OPEN_MODELS = new Set(['fable']);
const OPEN_EFFORTS = new Set(['max']);
const ROUTE_HINT = 'pass the model and effort that bossy route (build, diagnose) or bossy route-memory pick (other kinds) gives.';
const FAMILIES = ['haiku', 'sonnet', 'opus', 'fable'];
const BUILD_CAPABLE = new Set(['sonnet', 'opus', 'fable']);
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILT_IN_MODELS = { Explore: 'haiku' };
const SESSION_MODEL_AGENTS = new Set(['', 'general-purpose', 'Plan']);
const JUDGMENT_VERBS = new Set(['critique', 'review', 'judge', 'assess', 'evaluate', 'audit', 'compare', 'recommend', 'decide', 'choose', 'design', 'redesign', 'plan', 'propose', 'simplify', 'improve', 'bekritiseer', 'beoordeel', 'ontwerp', 'herontwerp', 'vergelijk', 'kies', 'verbeter', 'beslis']);
const BUILD_VERBS = new Set(['build', 'implement', 'fix', 'add', 'make', 'write', 'create', 'edit', 'refactor', 'rename', 'update', 'bouw', 'maak', 'schrijf', 'voeg', 'pas']);
const DESIGN_SKILL = /(?<![\w.-]|\w\/)(?:design[- ]?skills?|ontwerpskills?|designsysteem)\b|(?<![\w./])\/[\w-]+:(?:critique|audit|design|redesign)\b/i;
const DESIGN_WORD = /(?<![\w./-])(?:[Dd]esign|[Oo]ntwerp|UI|ui|[Uu]ser [Ii]nterface)(?![\w/-]|\.\w|[ \t]+(?:docs?|documents?|tests?|tokens?)\b)/;
const LOOKUP_AGENTS = new Set(['Explore', 'bossy:researcher']);
const NOT_DONE = /^\S+\s+(?:nothing|no|none|not|niet|geen)\b/i;
const REPLY_WRITE = /^write\s+(?:(?:only|at most|with the write tool)\b|[~/]|(?:(?:the|your|one|a)\s+)?(?:(?:full|short|final)\s+)?(?:result|answer|reply|findings|list|table|report|summary|output)s?\b)/i;
const NOUN_OR_VERB = /^(?:plan|design)\s+(?!(?:the|a|an|it|this|these|that|those|how|which|what|whether|each|every|all|my|our|your|de|het|een)\b)/i;
const DETERMINERS = new Set(['the', 'a', 'an', 'this', 'these', 'those', 'every', 'each', 'all', 'de', 'het', 'een']);
const NEW_SKILL_OR_AGENT = /\b(?:write|writing|create|creating|add|adding|build|building)\s+(?:an?\s+)?new\s+(?:[\w-]+\s+)?(?:skill|agent)\b|\b(?:create|creating)\s+(?:an?\s+)?(?:[\w-]+\s+)?(?:skill|agent)\b/i;
const JUDGMENT_PHRASE = /\bsecurity\s+vulnerabilit\w*|\b(?:check|review)(?:s|ing)?\s+(?:the\s+)?(?:finished|completed|built)\s+work\b/i;
const NEEDLESS = /^remov\w*\b.*\b(?:needless|unnecessary)\b/i;
const PLAN_FILE = /(?:~\/|\.{1,2}\/|\/)?[\w.@+-]+(?:\/[\w.@+-]+)*\.md\b/g;
const PLAN_FILE_MAX_BYTES = 2 * 1024 * 1024;
const TRANSCRIPT_TAIL_BYTES = 1024 * 1024;
const LAUNCHES_KEPT = 20;
const JUDGMENT_FLOOR = 'opus/medium';
const BUILD_FLOOR = 'sonnet/low';
const ROUTE_LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const USER_FLOOR_DAYS = 90;
const ROUTE_MAX_AGE_MS = 30 * 60000;
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const PLAN_MODEL = /\bModel:\s*([\w.-]+)(?:\s+(low|medium|high|xhigh|max)\b(?:\s+(R\d+)\b)?)?/i;

const familyOf = (model) => String(model ?? '').toLowerCase().split(/[^a-z]+/).find((word) => FAMILIES.includes(word));

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function frontmatterOf(file) {
  try {
    const block = fs.readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    return Object.fromEntries(block.split(/\r?\n/).map((line) => line.match(/^(\w+):\s*"?([^"]*?)"?\s*$/)).filter(Boolean).map((match) => [match[1], match[2]]));
  } catch {
    return {};
  }
}

function childrenOf(dir) {
  try {
    return fs.readdirSync(dir).map((child) => path.join(dir, child));
  } catch {
    return [];
  }
}

function pluginAgentFiles(plugin, name) {
  const cache = path.join(os.homedir(), '.claude/plugins/cache');
  return childrenOf(cache).flatMap((marketplace) => childrenOf(path.join(marketplace, plugin))).map((version) => path.join(version, 'agents', name + '.md')).filter((file) => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
}

function agentFrontmatter(type, cwd) {
  if (SESSION_MODEL_AGENTS.has(type) || type in BUILT_IN_MODELS) return {};
  const colon = type.indexOf(':');
  const plugin = colon < 0 ? '' : type.slice(0, colon);
  const name = type.slice(colon + 1);
  if (plugin === 'bossy') return frontmatterOf(path.join(PLUGIN_ROOT, 'agents', name + '.md'));
  const files = plugin ? pluginAgentFiles(plugin, name) : [path.join(cwd, '.claude/agents', name + '.md'), path.join(os.homedir(), '.claude/agents', name + '.md')];
  const file = files.find((candidate) => fs.existsSync(candidate));
  return file ? frontmatterOf(file) : {};
}

function sessionModel(transcript) {
  if (typeof transcript !== 'string' || transcript === '') return undefined;
  try {
    const fd = fs.openSync(transcript, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const start = Math.max(0, size - TRANSCRIPT_TAIL_BYTES);
      const buffer = Buffer.alloc(size - start);
      fs.readSync(fd, buffer, 0, buffer.length, start);
      for (const line of buffer.toString('utf8').split('\n').reverse()) {
        if (!line.includes('"assistant"')) continue;
        try {
          const entry = JSON.parse(line);
          if (entry?.type === 'assistant' && familyOf(entry.message?.model)) return entry.message.model;
        } catch {}
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {}
  return undefined;
}

function resolveRun(call, event, cwd) {
  const type = String(call.subagent_type ?? '');
  const front = agentFrontmatter(type, cwd);
  const named = call.model || front.model || BUILT_IN_MODELS[type];
  const model = !named || named === 'inherit' ? sessionModel(event.transcript_path) : named;
  return { model, effort: call.effort || front.effort };
}

const clean = (text) => text.replace(/^(?:[\s*_#>()[\],.]|[-+](?=\s)|\d+[.)](?=\s))+/, '').replace(/^(?:then|also|please|now|first|next|finally)\s+/i, '').trim();

function isLabel(part) {
  const words = part.split(/\s+/);
  return words.length <= 2 || (words.length <= 4 && !words.some((word) => DETERMINERS.has(word.toLowerCase())));
}

function clausesOf(text) {
  return String(text ?? '').split(/(?<=[.!?])\s+|\n+/).flatMap((sentence) => {
    const parts = sentence.split(/:(?=[\s*]|$)/).map(clean);
    return parts.filter((part, index) => index === parts.length - 1 || !isLabel(part));
  }).flatMap((part) => part.split(/;|,\s*then\b|\s+and\s+/i)).map(clean).filter(Boolean);
}

const firstWord = (clause) => (NOT_DONE.test(clause) ? undefined : clause.match(/^([A-Za-z]+)(?=\s|$)/)?.[1].toLowerCase());

const textOf = (call) => [call.description, call.prompt].map((part) => String(part ?? '')).join('\n');

function planTasks(text, cwd) {
  const task = text.match(/\btask\s+(\d+)\b/i)?.[1];
  if (!task) return [];
  const section = new RegExp('^#{1,6}\\s*Task\\s+' + task + '\\b[:.]?\\s*(.*)$([\\s\\S]*?)(?=^#{1,6}\\s|(?![\\s\\S]))', 'im');
  return [...new Set(text.match(PLAN_FILE) ?? [])].flatMap((name) => {
    const file = path.resolve(cwd, name.replace(/^~(?=\/)/, os.homedir()));
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size > PLAN_FILE_MAX_BYTES) return [];
      const match = fs.readFileSync(file, 'utf8').match(section);
      if (!match) return [];
      const model = match[2].match(PLAN_MODEL);
      return [{ heading: match[1], floor: model && familyOf(model[1]) ? { model: model[1], effort: model[2]?.toLowerCase() } : null, haikuRule: RULES.some((rule) => rule.id === model?.[3] && rule.model === 'haiku') }];
    } catch {
      return [];
    }
  });
}

function workOf(call, tasks) {
  const text = textOf(call);
  const clauses = [...clausesOf(text), ...tasks.map((task) => task.heading).flatMap(clausesOf)];
  const type = String(call.subagent_type ?? '');
  const judgment = (type === 'bossy:checker' && type)
    || text.match(DESIGN_SKILL)?.[0]
    || (!LOOKUP_AGENTS.has(type) && text.match(DESIGN_WORD)?.[0])
    || text.match(NEW_SKILL_OR_AGENT)?.[0]
    || text.match(JUDGMENT_PHRASE)?.[0]
    || clauses.find((clause) => (JUDGMENT_VERBS.has(firstWord(clause)) && !NOUN_OR_VERB.test(clause)) || NEEDLESS.test(clause));
  if (judgment) return { kind: 'judgment', cue: judgment };
  const build = (type === 'bossy:builder' && type) || clauses.find((clause) => BUILD_VERBS.has(firstWord(clause)) && !REPLY_WRITE.test(clause));
  return build ? { kind: 'build', cue: build } : null;
}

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

const firstWordOf = (text) => String(text ?? '').toLowerCase().match(/[\p{L}\d][\p{L}\d-]*/u)?.[0] ?? '';

function userFloors(agent, work, pick) {
  const pickScope = agent.startsWith('bossy:') && pick?.kind && pick?.domain ? pick : null;
  const oldest = new Date(Date.now() - USER_FLOOR_DAYS * 86400000).toISOString().slice(0, 10);
  let text = '';
  try {
    text = fs.readFileSync(ROUTE_LOG, 'utf8');
  } catch {
    return [];
  }
  return text.split('\n').filter((line) => line.includes('user-floor')).flatMap((line) => {
    try {
      const entry = JSON.parse(line);
      const isLive = entry?.outcome === 'user-floor' && typeof entry.date === 'string' && entry.date >= oldest;
      const inScope = (entry.agent === agent && entry.work === work) || Boolean(pickScope && agentOfKind(entry.kind) === agent && entry.kind === pickScope.kind && entry.domain === pickScope.domain);
      return isLive && inScope && familyOf(entry.model) ? [entry] : [];
    } catch {
      return [];
    }
  });
}

function isBelow(run, floor) {
  const runRank = FAMILIES.indexOf(familyOf(run.model));
  const floorRank = FAMILIES.indexOf(familyOf(floor.model));
  if (runRank !== floorRank) return runRank < floorRank;
  return Boolean(floor.effort && run.effort) && EFFORTS.indexOf(run.effort) < EFFORTS.indexOf(floor.effort);
}

function userFloorCheck(call, run, cwd) {
  if (!run.model) return null;
  const agent = call.subagent_type || 'general-purpose';
  const work = firstWordOf(call.description);
  let repo;
  const inRepo = (entry) => typeof entry.repo !== 'string' || entry.repo === (repo ??= repoOf(cwd));
  const floors = userFloors(agent, work, lastPick(cwd)).filter((entry) => isBelow(run, entry) && inRepo(entry));
  if (floors.length === 0) return null;
  const sameTask = (entry) => typeof entry.description === 'string' && typeof entry.repo === 'string' && entry.description === String(call.description ?? '') && entry.repo === (repo ??= repoOf(cwd));
  const isHard = (entry) => Boolean(entry.kind) || !agent.startsWith('bossy:') || sameTask(entry);
  const floor = floors.find(isHard) ?? floors[0];
  const pair = floor.model + (floor.effort ? '/' + floor.effort : '');
  const scope = floor.kind ? '"' + floor.kind + '" in ' + floor.domain : '"' + work + '" work';
  const text = 'agent-guard: ' + agent + ' would run ' + run.model + (run.effort ? '/' + run.effort : '') + ' on ' + scope + ', below the user floor ' + pair + ' set ' + floor.date + ' in ' + ROUTE_LOG;
  if (isHard(floor)) return { deny: text + '. Relaunch with ' + pair + ' or higher.' };
  return { advice: text + ' for "' + (floor.description ?? floor.work) + '". If it is the same work, relaunch with ' + pair + ' or higher.' };
}

function realCwd(cwd) {
  try {
    return fs.realpathSync(cwd);
  } catch {
    return cwd;
  }
}

const routeFileOf = (cwd) => path.join(stateDir(), 'route-last-route-' + keyOf(realCwd(cwd)) + '.json');

function isFreshHaikuRoute(route) {
  const age = Date.now() - Date.parse(route?.at);
  return route?.model === 'haiku' && age >= 0 && age <= ROUTE_MAX_AGE_MS;
}

const isRoutedHaiku = (call, run, cwd) => call.subagent_type === 'bossy:builder' && familyOf(run.model) === 'haiku' && isFreshHaikuRoute(readJson(routeFileOf(cwd)));

function lastPick(cwd) {
  try {
    return readJson(path.join(stateDir(), 'route-last-pick-' + keyOf(realCwd(cwd)) + '.json'));
  } catch {
    return null;
  }
}

function recordLaunch(event, call, run, cwd) {
  try {
    const pick = lastPick(cwd);
    const file = sessionStateFile('route-launches', String(event.session_id ?? ''));
    const launch = { at: new Date().toISOString(), subagent_type: call.subagent_type ?? null, model: run.model ?? null, effort: run.effort ?? null, description: call.description ?? null, pick };
    withLock(file, () => {
      const launches = readJson(file);
      writeAtomic(file, JSON.stringify([...(Array.isArray(launches) ? launches : []), launch].slice(-LAUNCHES_KEPT)));
    });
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
  if (routedHaiku) fs.rmSync(routeFileOf(cwd), { force: true });
  recordLaunch(event, call, run, cwd);
  if (!advise) return null;
  const routeLines = String(call.subagent_type ?? '').startsWith('bossy:') ? advice(call, run) : [];
  const shownRoute = routeLines.length > 0 && claimBurst(String(event.session_id ?? '')) ? routeLines : [];
  const lines = [userFloor?.advice, floorAdvice(call, run, workOf(call, tasks), isRouted), ...shownRoute].filter(Boolean);
  if (lines.length === 0) return null;
  return { json: { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: lines.join('\n') } }, fingerprint: String(Date.now()) };
}
