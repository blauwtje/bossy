import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { modeFor } from '../lib/mode.mjs';
import { CHECK_KIND, agentOfKind, repoOf } from '../lib/route-table.mjs';
import { appendLine, sessionStateFile } from '../lib/state-files.mjs';

const ROUTE_LOG = process.env.BOSSY_ROUTE_MEMORY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/outcomes.jsonl');
const FAMILIES = ['haiku', 'sonnet', 'opus', 'fable'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const INSTRUCTION = /\b(?:should|moet\w*|had|use|gebruik\w*|instead|liever|switch|redo|again|opnieuw)\b/i;
const TASK_SENTENCE = /^\s*(?:update|write|add|change|fix|make|edit|create|build|implement|rename|refactor|document|schrijf|voeg|pas|maak|bouw|werk)\b/i;
const SPEAKER_OR_PROMPT_TALK = /\b(?:i|ik|prompt\w*|forma\w*)\b/i;
const MAX_CORRECTION_WORDS = 15;
const NEGATIONS = new Set(['niet', 'not', 'no', 'zonder', 'geen']);
const NEGATION_ENDS = new Set(['maar', 'but', 'instead', 'wel']);
const CONTRAST = new RegExp('\\b(?:' + [...NEGATIONS].join('|') + ')\\s+(?:' + FAMILIES.join('|') + ')\\b[^.,;:!?\\n]*\\b(?:' + [...NEGATION_ENDS].join('|') + ')\\b', 'i');
const VERSION = /^\.?\d[\d.]*$/;
const TOP_EFFORT = 'xhigh';
const BUILD_KIND = 'Build a task, or write a skill, agent or doc';
const DEFAULT_KIND_OF_AGENT = new Map([['bossy:builder', BUILD_KIND], ['bossy:checker', CHECK_KIND]]);
const MIN_SHARED_WORD = 4;
const CLAUSE_END = /[.,;:!?\n]/;
const FLOOR_DAYS = 90;

const familyOf = (model) => String(model ?? '').toLowerCase().split(/[^a-z]+/).find((word) => FAMILIES.includes(word));
const firstWordOf = (text) => String(text ?? '').toLowerCase().match(/[\p{L}\d][\p{L}\d-]*/u)?.[0] ?? '';

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

const topRung = (effort) => (effort === 'max' ? TOP_EFFORT : effort);
const only = (named) => (named.size === 1 ? [...named][0] : undefined);
const wordsOf = (text) => new Set(String(text ?? '').toLowerCase().match(/[\p{L}\d]+/gu) ?? []);

function namedIn(prompt) {
  const words = prompt.toLowerCase().split(/(?=[.,;:!?\n])|[^\p{L}\d.,;:!?\n]+/u).filter(Boolean);
  const effortWord = /\beffort\b/i.test(prompt);
  let negated = false;
  let afterModel = false;
  const models = new Set();
  const efforts = new Set();
  for (const word of words) {
    if (CLAUSE_END.test(word[0]) && !VERSION.test(word)) negated = false;
    const bare = word.replace(/^[.,;:!?\n]+/, '');
    if (afterModel && VERSION.test(word)) continue;
    const followsModel = afterModel;
    afterModel = false;
    if (NEGATIONS.has(bare)) negated = true;
    else if (NEGATION_ENDS.has(bare)) negated = false;
    else if (negated) continue;
    else if (FAMILIES.includes(bare)) {
      models.add(bare);
      afterModel = true;
    } else if (EFFORTS.includes(bare) && (effortWord || followsModel)) efforts.add(topRung(bare));
  }
  return { model: only(models), effort: only(efforts) };
}

function instructionText(prompt) {
  if (prompt.trimStart().startsWith('/')) return '';
  const all = prompt.split(/(?<=[.!?])\s+|\n+/);
  const short = (text) => text.trim().split(/\s+/).length <= MAX_CORRECTION_WORDS;
  const first = all[0];
  const lead = short(first) ? first : first.split(/[,;:]\s/)[0];
  const longLead = first.trim().endsWith('?') || SPEAKER_OR_PROMPT_TALK.test(first) || !short(lead) ? [] : [lead];
  const sentences = short(prompt) ? all : longLead;
  return sentences.filter((sentence) => !sentence.trim().endsWith('?') && (INSTRUCTION.test(sentence) || CONTRAST.test(sentence)) && !SPEAKER_OR_PROMPT_TALK.test(sentence) && !TASK_SENTENCE.test(sentence)).join('\n');
}

function correctionOf(fullPrompt, launch) {
  const launched = familyOf(launch?.model);
  if (!launched) return null;
  const prompt = instructionText(fullPrompt);
  if (!prompt) return null;
  const { model, effort } = namedIn(prompt);
  if (model && FAMILIES.indexOf(model) > FAMILIES.indexOf(launched)) return { model, ...(effort && { effort }) };
  if ((!model || model === launched) && effort && EFFORTS.indexOf(effort) > EFFORTS.indexOf(topRung(launch.effort) ?? '')) return { model: launched, effort };
  return null;
}


function kindScope(agent, pick) {
  if (!agent.startsWith('bossy:') || !pick?.kind || !pick?.domain) return null;
  if (agentOfKind(pick.kind) === agent) return { kind: pick.kind, domain: pick.domain };
  const kind = DEFAULT_KIND_OF_AGENT.get(agent);
  return kind ? { kind, domain: pick.domain } : null;
}

function floorEntry(launch, correction, cwd) {
  const agent = launch.subagent_type || 'general-purpose';
  const date = new Date().toISOString().slice(0, 10);
  const scope = kindScope(agent, launch.pick) ?? { agent, work: firstWordOf(launch.description), description: String(launch.description ?? ''), repo: repoOf(cwd) };
  return { date, ...scope, ...correction, outcome: 'user-floor', cause: 'user correction of a ' + launch.model + ' launch' };
}

function launchNamedBy(prompt, launches) {
  const said = [...wordsOf(prompt)].filter((word) => word.length >= MIN_SHARED_WORD && !FAMILIES.includes(word) && !EFFORTS.includes(word) && !INSTRUCTION.test(word));
  const named = launches.findLast((launch) => {
    const described = wordsOf(launch?.description);
    return said.some((word) => described.has(word));
  });
  return named ?? launches.at(-1);
}

const scopeText = (entry) => (entry.kind ? '"' + entry.kind + '" in ' + entry.domain : entry.agent + ' work starting "' + entry.work + '"');

runHook((event) => {
  if (modeFor(event.session_id) !== 'full') return null;
  const prompt = typeof event.prompt === 'string' ? event.prompt : '';
  const launches = readJson(sessionStateFile('route-launches', String(event.session_id ?? '')));
  const launch = Array.isArray(launches) && launches.length ? launchNamedBy(prompt, launches) : null;
  const correction = prompt && launch && correctionOf(prompt, launch);
  if (!correction) return null;
  const entry = floorEntry(launch, correction, typeof event.cwd === 'string' && event.cwd ? event.cwd : process.cwd());
  appendLine(ROUTE_LOG, JSON.stringify(entry));
  const floor = entry.model + (entry.effort ? '/' + entry.effort : '');
  const text = 'route-correction: user floor ' + floor + ' for ' + scopeText(entry) + ' saved to ' + ROUTE_LOG + ' for ' + FLOOR_DAYS + ' days.';
  return { json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } }, fingerprint: String(Date.now()) };
});
