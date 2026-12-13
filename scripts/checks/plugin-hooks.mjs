import fs from 'node:fs';
import { assertNoProblems } from '../lib/report.mjs';

const HOOKS_FILE = 'hooks/hooks.json';
const REQUIRED_HOOKS = [
  { event: 'PreToolUse', matcher: 'Bash|Agent', script: 'scripts/hooks/pre-tool.mjs' },
  { event: 'UserPromptSubmit', matcher: '', script: 'scripts/hooks/route-correction.mjs' }
];
const MAX_TIMEOUT_SECONDS = 600;
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}"?\/([^\s"']+)/g;

function commandHooks(config) {
  const events = config?.hooks;
  if (events === null || typeof events !== 'object') return null;
  return Object.entries(events).flatMap(([event, groups]) => (Array.isArray(groups) ? groups : []).flatMap((group) =>
    (Array.isArray(group?.hooks) ? group.hooks : []).filter((hook) => hook?.type === 'command').map((hook) => ({
      event, matcher: group.matcher ?? '', timeout: hook.timeout, isExecForm: Array.isArray(hook.args), text: [hook.command, ...(Array.isArray(hook.args) ? hook.args : [])].join(' ')
    }))));
}

function pluginTargets(text) {
  return [...text.matchAll(PLUGIN_PATH)].map((match) => match[1]);
}

const listed = (items) => items.join(', ').replace(/, (?=[^,]*$)/, ' and ');

function missingHookProblems(hooks) {
  const problems = REQUIRED_HOOKS.filter((required) => !hooks.some(({ event, matcher, text }) =>
    event === required.event && matcher === required.matcher && pluginTargets(text).includes(required.script)))
    .map(({ event, matcher, script }) => `${HOOKS_FILE}: no ${event} hook ${matcher ? `for ${matcher} ` : ''}runs \${CLAUDE_PLUGIN_ROOT}/${script}`);
  if (hooks.length !== REQUIRED_HOOKS.length) problems.push(`${HOOKS_FILE} registers ${hooks.length} hooks; bossy registers exactly ${REQUIRED_HOOKS.length}`);
  return problems;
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
  problems.push(...hooks.filter(({ timeout }) => timeout > MAX_TIMEOUT_SECONDS)
    .map(({ event, timeout }) => `${HOOKS_FILE}: a ${event} hook has timeout ${timeout}, over ${MAX_TIMEOUT_SECONDS} seconds; give the timeout in seconds`));
  return [...problems, ...missingHookProblems(hooks)];
}

export function checkPluginHooks(report, repository) {
  assertNoProblems(
    report,
    hookProblems(repository),
    1,
    'plugin hooks',
    `${HOOKS_FILE} exists, names only existing scripts in exec form and runs ${listed(REQUIRED_HOOKS.map(({ event, script }) => `${script} on ${event}`))}`
  );
}
