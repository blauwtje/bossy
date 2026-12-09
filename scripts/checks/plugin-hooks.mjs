import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const HOOKS_FILE = 'hooks/hooks.json';
const CAP_SCRIPT = 'scripts/hooks/cap-subagent-timeout.mjs';
const STOP_SCRIPT = 'scripts/hooks/stop-proof.mjs';
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}"?\/([^\s"']+)/g;

function commandHooks(config) {
  const events = config?.hooks;
  if (events === null || typeof events !== 'object') return null;
  return Object.entries(events).flatMap(([event, groups]) => (Array.isArray(groups) ? groups : []).flatMap((group) =>
    (Array.isArray(group?.hooks) ? group.hooks : []).filter((hook) => hook?.type === 'command').map((hook) => ({
      event, matcher: group.matcher ?? '', text: [hook.command, ...(Array.isArray(hook.args) ? hook.args : [])].join(' ')
    }))));
}

function pluginTargets(text) {
  return [...text.matchAll(PLUGIN_PATH)].map((match) => match[1]);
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
  const capped = hooks.some(({ event, matcher, text }) => event === 'PreToolUse' && runsOnBash(matcher) && pluginTargets(text).includes(CAP_SCRIPT));
  if (!capped) problems.push(`${HOOKS_FILE}: no PreToolUse Bash hook runs \${CLAUDE_PLUGIN_ROOT}/${CAP_SCRIPT}`);
  const proofGated = hooks.some(({ event, text }) => event === 'Stop' && pluginTargets(text).includes(STOP_SCRIPT));
  if (!proofGated) problems.push(`${HOOKS_FILE}: no Stop hook runs \${CLAUDE_PLUGIN_ROOT}/${STOP_SCRIPT}`);
  return problems;
}

export function checkPluginHooks(report, repository) {
  assertNoProblems(
    report,
    hookProblems(repository),
    1,
    'plugin hooks',
    `${HOOKS_FILE} exists, names only existing scripts and runs ${CAP_SCRIPT} on PreToolUse Bash and ${STOP_SCRIPT} on Stop`
  );
}
