import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { capTimeout } from '../scripts/hooks/cap-subagent-timeout.mjs';
import { modeHome, REPOSITORY_ROOT } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/pre-tool.mjs');
const CAP = 120000;
const HOME = modeHome('full');

function runHook(stdin) {
  const run = spawnSync(process.execPath, [HOOK], { input: stdin, encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME } });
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

function cappedContext(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
}

test('a capped subagent Bash call tells the model the cap and how to run longer work', () => {
  for (const home of [HOME, modeHome('lite')]) {
    const run = spawnSync(process.execPath, [HOOK], { input: hookInput({ command: 'npx playwright test', timeout: 600000 }, SUBAGENT), encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
    const context = cappedContext(run);
    assert.match(context, /120 s/);
    assert.match(context, /run_in_background/);
  }
});

test('a subagent Bash call without a timeout is capped when BASH_DEFAULT_TIMEOUT_MS lies over the cap', () => {
  process.env.BASH_DEFAULT_TIMEOUT_MS = '300000';
  try {
    const { command, timeout } = updatedInput(runHook(hookInput({ command: 'npm test' }, SUBAGENT)));
    assert.equal(timeout, CAP);
    assert.match(command, /--timeout 115 -- /);
  } finally {
    delete process.env.BASH_DEFAULT_TIMEOUT_MS;
  }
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

test('the cap module leaves an event without a Bash input alone', () => {
  assert.equal(capTimeout({ tool_name: 'Bash', agent_id: 'a', tool_input: null }), null);
});
