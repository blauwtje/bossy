import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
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

test('a BOM before the JSON input is ignored', () => {
  const input = updatedInput(runHook(String.fromCharCode(0xfeff) + hookInput({ command: 'ls', timeout: 600000 }, SUBAGENT)));
  assert.equal(input.timeout, CAP);
});

test('broken or empty input ends quietly without blocking', () => {
  for (const stdin of ['{not json', '', 'null', '"text"', JSON.stringify({ ...SUBAGENT, tool_name: 'Bash' })]) {
    assertUntouched(runHook(stdin));
  }
});

const execHook = (script, timeout) => ({ type: 'command', command: 'node', args: [`\${CLAUDE_PLUGIN_ROOT}/${script}`], timeout, onFailure: 'continue' });
const CAP_HOOK = execHook('scripts/hooks/cap-subagent-timeout.mjs', 10);
const STOP_HOOK = execHook('scripts/hooks/stop-proof.mjs', 15);
const SESSION_HOOK = execHook('scripts/hooks/session-context.mjs', 5);
const AGENT_HOOK = execHook('scripts/hooks/agent-guard.mjs', 5);
const LOOP_HOOK = execHook('scripts/hooks/loop-guard.mjs', 5);
const PROOF_HOOK = execHook('scripts/hooks/proof-snapshot.mjs', 15);
const PROMPT_HOOK = execHook('scripts/hooks/route-correction.mjs', 5);
const hooksFile = ({ capHook = CAP_HOOK, matcher = 'Bash', stopHook = STOP_HOOK, subagentStopHook = STOP_HOOK, sessionHook = SESSION_HOOK, sessionMatcher = 'startup|compact|clear', agentHook = AGENT_HOOK, agentMatcher = 'Agent', loopHook = LOOP_HOOK, proofHook = PROOF_HOOK, promptHook = PROMPT_HOOK } = {}) => JSON.stringify({
  hooks: {
    ...(promptHook ? { UserPromptSubmit: [{ hooks: [promptHook] }] } : {}),
    PreToolUse: [{ matcher, hooks: [capHook] }, ...(agentHook ? [{ matcher: agentMatcher, hooks: [agentHook] }] : [])],
    ...(proofHook ? { PostToolUse: [{ matcher: 'Bash|REPL', hooks: [proofHook] }] } : {}),
    ...(loopHook ? { PostToolUseFailure: [{ hooks: [loopHook] }] } : {}),
    ...(sessionHook ? { SessionStart: [{ matcher: sessionMatcher, hooks: [sessionHook] }] } : {}),
    ...(stopHook ? { Stop: [{ hooks: [stopHook] }] } : {}),
    SubagentStop: [{ hooks: [subagentStopHook].filter(Boolean) }]
  }
});
const SCRIPT_FILE = Object.fromEntries(['cap-subagent-timeout', 'stop-proof', 'session-context', 'agent-guard', 'loop-guard', 'session-audit', 'proof-snapshot', 'route-correction'].map((name) => [`scripts/hooks/${name}.mjs`, '// hook\n']));
const checkHooks = (files) => checkOutcome(checkPluginHooks, files);

test('a hooks file that wires the cap and the proof gate to existing scripts in exec form passes', () => {
  const result = checkHooks({ 'hooks/hooks.json': hooksFile(), ...SCRIPT_FILE });
  assert.equal(result.ok, true, result.detail);
});

test('the shipped hooks file passes', () => {
  const result = checkOutcome(checkPluginHooks, {
    'hooks/hooks.json': fs.readFileSync(path.join(REPOSITORY_ROOT, 'hooks/hooks.json'), 'utf8'),
    ...SCRIPT_FILE
  });
  assert.equal(result.ok, true, result.detail);
});

test('a cap hook that matches every tool passes', () => {
  for (const matcher of ['*', '']) {
    const result = checkHooks({ 'hooks/hooks.json': hooksFile({ matcher }), ...SCRIPT_FILE });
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
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ capHook: execHook('scripts/hooks/gone.mjs', 10) }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/hooks\/gone\.mjs, which does not exist/);
});

test('a hook run through a shell fails, since Windows without Git Bash cannot run it', () => {
  const shellHook = { type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/cap-subagent-timeout.mjs"', timeout: 10 };
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ capHook: shellHook }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /PreToolUse hook runs a shell command; give "command": "node" and the script in "args"/);
});

test('a hooks file without the Bash cap hook, or running it by a relative path, fails', () => {
  const relative = { type: 'command', command: 'node', args: ['scripts/hooks/cap-subagent-timeout.mjs'] };
  for (const hooks of [hooksFile({ matcher: 'Edit' }), hooksFile({ capHook: relative })]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, /no PreToolUse hook for Bash runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/cap-subagent-timeout\.mjs/);
  }
});

test('a hooks file without the repo map on SessionStart startup, compact and clear fails', () => {
  for (const hooks of [hooksFile({ sessionHook: null }), hooksFile({ sessionMatcher: 'startup' }), hooksFile({ sessionMatcher: 'startup|clear' })]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, /no SessionStart hook for startup, compact and clear runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/session-context\.mjs/);
  }
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ sessionMatcher: '' }), ...SCRIPT_FILE });
  assert.equal(result.ok, true, result.detail);
});

test('a hooks file without the proof gate on Stop or on SubagentStop fails', () => {
  const relative = { type: 'command', command: 'node', args: ['scripts/hooks/stop-proof.mjs'] };
  for (const [event, hooks] of [['Stop', hooksFile({ stopHook: null })], ['Stop', hooksFile({ stopHook: relative })], ['SubagentStop', hooksFile({ subagentStopHook: null })]]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, new RegExp(`no ${event} hook runs \\$\\{CLAUDE_PLUGIN_ROOT\\}/scripts/hooks/stop-proof\\.mjs`));
  }
});

test('a hooks file without the agent guard on Agent or the loop guard on failures fails', () => {
  for (const [hooks, pattern] of [
    [hooksFile({ agentHook: null }), /no PreToolUse hook for Agent runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/agent-guard\.mjs/],
    [hooksFile({ agentMatcher: 'Bash' }), /no PreToolUse hook for Agent runs/],
    [hooksFile({ loopHook: null }), /no PostToolUseFailure hook runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/loop-guard\.mjs/]
  ]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  }
});
