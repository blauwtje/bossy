import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const HOOKS_FILE = 'hooks/hooks.json';
const CAP_SCRIPT = 'scripts/hooks/cap-subagent-timeout.mjs';
const STOP_SCRIPT = 'scripts/hooks/stop-proof.mjs';
const SESSION_SCRIPT = 'scripts/hooks/session-context.mjs';
const PROOF_EVENTS = ['Stop', 'SubagentStop'];
const MAP_SOURCES = ['startup', 'compact', 'clear'];
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}"?\/([^\s"']+)/g;

function commandHooks(config) {
  const events = config?.hooks;
  if (events === null || typeof events !== 'object') return null;
  return Object.entries(events).flatMap(([event, groups]) => (Array.isArray(groups) ? groups : []).flatMap((group) =>
    (Array.isArray(group?.hooks) ? group.hooks : []).filter((hook) => hook?.type === 'command').map((hook) => ({
      event, matcher: group.matcher ?? '', isExecForm: Array.isArray(hook.args), text: [hook.command, ...(Array.isArray(hook.args) ? hook.args : [])].join(' ')
    }))));
}

function pluginTargets(text) {
  return [...text.matchAll(PLUGIN_PATH)].map((match) => match[1]);
}

function runsOnMapSources(matcher) {
  return matcher === '' || matcher === '*' || MAP_SOURCES.every((source) => matcher.split('|').includes(source));
}

function runsOnBash(matcher) {
  return matcher === '' || matcher === '*' || /\bBash\b/.test(matcher);
}

function hookProblems(repository) {
  const file = repository.join(HOOKS_FILE);
  if (!fs.existsSync(file)) return [`${HOOKS_FILE} is missing`];
  let config;
  try {
    config = JSON.parse(repository.text(file));
  } catch {
    return [`${HOOKS_FILE} is not valid JSON`];
  }
  const hooks = commandHooks(config);
  if (hooks === null) return [`${HOOKS_FILE} has no top-level "hooks" object`];
  const problems = hooks.flatMap(({ text }) => pluginTargets(text))
    .filter((target) => !fs.existsSync(repository.join(target)))
    .map((target) => `${HOOKS_FILE} names \${CLAUDE_PLUGIN_ROOT}/${target}, which does not exist`);
  problems.push(...hooks.filter(({ isExecForm }) => !isExecForm)
    .map(({ event }) => `${HOOKS_FILE}: a ${event} hook runs a shell command; give "command": "node" and the script in "args"`));
  const capped = hooks.some(({ event, matcher, text }) => event === 'PreToolUse' && runsOnBash(matcher) && pluginTargets(text).includes(CAP_SCRIPT));
  if (!capped) problems.push(`${HOOKS_FILE}: no PreToolUse Bash hook runs \${CLAUDE_PLUGIN_ROOT}/${CAP_SCRIPT}`);
  const mapped = hooks.some(({ event, matcher, text }) => event === 'SessionStart' && runsOnMapSources(matcher) && pluginTargets(text).includes(SESSION_SCRIPT));
  if (!mapped) problems.push(`${HOOKS_FILE}: no SessionStart hook for ${MAP_SOURCES.join(', ').replace(/, (?=[^,]*$)/, ' and ')} runs \${CLAUDE_PLUGIN_ROOT}/${SESSION_SCRIPT}`);
  for (const gatedEvent of PROOF_EVENTS) {
    const isGated = hooks.some(({ event, text }) => event === gatedEvent && pluginTargets(text).includes(STOP_SCRIPT));
    if (!isGated) problems.push(`${HOOKS_FILE}: no ${gatedEvent} hook runs \${CLAUDE_PLUGIN_ROOT}/${STOP_SCRIPT}`);
  }
  return problems;
}

export function checkPluginHooks(report, repository) {
  assertNoProblems(
    report,
    hookProblems(repository),
    1,
    'plugin hooks',
    `${HOOKS_FILE} exists, names only existing scripts in exec form and runs ${CAP_SCRIPT} on PreToolUse Bash, ${SESSION_SCRIPT} on SessionStart and ${STOP_SCRIPT} on Stop and SubagentStop`
  );
}
