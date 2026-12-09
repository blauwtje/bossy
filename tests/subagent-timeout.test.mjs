import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { checkPluginHooks } from '../scripts/checks/plugin-hooks.mjs';
import { checkOutcome } from './check-outcome.mjs';
import { REPOSITORY_ROOT } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/cap-subagent-timeout.mjs');
const CAP = 120000;

function runHook(stdin) {
  const run = spawnSync(process.execPath, [HOOK], { input: stdin, encoding: 'utf8' });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

function hookInput(toolInput, extra = {}) {
  return JSON.stringify({
    session_id: 's', cwd: '/tmp', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 't', tool_input: toolInput, ...extra
  });
}

const SUBAGENT = { agent_id: 'agent-abc123', agent_type: 'bossy:checker' };

function updatedInput(result) {
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(output.hookSpecificOutput.permissionDecision, undefined);
  return output.hookSpecificOutput.updatedInput;
}

function assertUntouched(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
}

test('a subagent Bash call with a timeout over the cap is lowered to the cap and keeps its other fields', () => {
  const input = updatedInput(runHook(hookInput({ command: 'npx playwright test', description: 'Run e2e', timeout: 600000 }, SUBAGENT)));
  assert.deepEqual(input, { command: 'npx playwright test', description: 'Run e2e', timeout: CAP });
});

test('a subagent Bash call without a timeout over the cap is left alone', () => {
  for (const timeout of [undefined, 60000, CAP, '60000', 'never']) {
    assertUntouched(runHook(hookInput({ command: 'ls', timeout }, SUBAGENT)));
  }
});

test('a subagent background Bash call is left alone', () => {
  assertUntouched(runHook(hookInput({ command: 'npm run dev', run_in_background: true }, SUBAGENT)));
});

test('a main-session Bash call is left alone, even with a long timeout', () => {
  assertUntouched(runHook(hookInput({ command: 'sleep 1' })));
  assertUntouched(runHook(hookInput({ command: 'sleep 1', timeout: 600000 })));
  assertUntouched(runHook(hookInput({ command: 'sleep 1' }, { agent_type: 'bossy:orchestrator' })));
});

test('another tool in a subagent is left alone', () => {
  assertUntouched(runHook(hookInput({ code: 'await $`ls`' }, { ...SUBAGENT, tool_name: 'REPL' })));
});

test('broken or empty input ends quietly without blocking', () => {
  for (const stdin of ['{not json', '', 'null', '"text"', JSON.stringify({ ...SUBAGENT, tool_name: 'Bash' })]) {
    assertUntouched(runHook(stdin));
  }
});

const GOOD_COMMAND = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/cap-subagent-timeout.mjs"';
const GOOD_STOP_COMMAND = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/stop-proof.mjs"';
const hooksFile = (command, matcher = 'Bash', stopCommand = GOOD_STOP_COMMAND) => JSON.stringify({
  hooks: {
    PreToolUse: [{ matcher, hooks: [{ type: 'command', command, timeout: 10 }] }],
    ...(stopCommand ? { Stop: [{ hooks: [{ type: 'command', command: stopCommand, timeout: 15 }] }] } : {})
  }
});
const SCRIPT_FILE = {
  'scripts/hooks/cap-subagent-timeout.mjs': '// hook\n',
  'scripts/hooks/stop-proof.mjs': '// hook\n'
};
const checkHooks = (files) => checkOutcome(checkPluginHooks, files);

test('a hooks file that wires the cap to an existing script passes', () => {
  const result = checkHooks({ 'hooks/hooks.json': hooksFile(GOOD_COMMAND), ...SCRIPT_FILE });
  assert.equal(result.ok, true, result.detail);
});

test('a cap hook that matches every tool passes', () => {
  for (const matcher of ['*', '']) {
    const result = checkHooks({ 'hooks/hooks.json': hooksFile(GOOD_COMMAND, matcher), ...SCRIPT_FILE });
    assert.equal(result.ok, true, result.detail);
  }
});

test('a missing hooks file fails', () => {
  const result = checkHooks(SCRIPT_FILE);
  assert.equal(result.ok, false);
  assert.match(result.detail, /hooks\/hooks\.json is missing/);
});

test('a hooks file that is not JSON fails', () => {
  const result = checkHooks({ 'hooks/hooks.json': '{', ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /not valid JSON/);
});

test('a hooks file naming a script that does not exist fails', () => {
  const result = checkHooks({ 'hooks/hooks.json': hooksFile('node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/gone.mjs"'), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/hooks\/gone\.mjs, which does not exist/);
});

test('a hooks file without the Bash cap hook, or running it by a relative path, fails', () => {
  for (const hooks of [hooksFile(GOOD_COMMAND, 'Edit'), hooksFile('node scripts/hooks/cap-subagent-timeout.mjs')]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, /no PreToolUse Bash hook runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/cap-subagent-timeout\.mjs/);
  }
});

test('a hooks file without the Stop proof hook, or running it by a relative path, fails', () => {
  for (const hooks of [hooksFile(GOOD_COMMAND, 'Bash', null), hooksFile(GOOD_COMMAND, 'Bash', 'node scripts/hooks/stop-proof.mjs')]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, /no Stop hook runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/stop-proof\.mjs/);
  }
});
