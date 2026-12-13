import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { modeHome, REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/pre-tool.mjs');
const REPLY = '**Reply:** /tmp/x/task.md, at most 2,000 tokens.';
const LONG_BASH = { tool_name: 'Bash', agent_id: 'agent-1', tool_input: { command: 'npm test', timeout: 600000 } };
const LOW_BUILDER = { tool_name: 'Agent', tool_input: { subagent_type: 'bossy:builder', description: 'Build it', prompt: REPLY, model: 'haiku', effort: 'low' } };
const NO_MODEL = { tool_name: 'Agent', tool_input: { subagent_type: 'bossy:builder', description: 'Build it', prompt: 'Goal: build it.' } };

function run(home, event, sessionId = 's1') {
  const tmp = tempDir('pre-tool-tmp-');
  const input = JSON.stringify({ session_id: sessionId, cwd: '/tmp', hook_event_name: 'PreToolUse', ...event });
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
}

test('mode off changes and adds nothing', () => {
  const home = modeHome('off');
  for (const event of [LONG_BASH, LOW_BUILDER, NO_MODEL]) assert.deepEqual(run(home, event), {});
});

test('mode lite, also when the mode file is missing, caps the timeout and denies, but adds no advice', () => {
  for (const home of [modeHome('lite'), modeHome()]) {
    assert.equal(run(home, LONG_BASH).updatedInput.timeout, 120000);
    assert.equal(run(home, LOW_BUILDER).permissionDecision, 'deny');
    assert.deepEqual(run(home, NO_MODEL), {});
  }
});

test('mode full caps the timeout, denies and advises', () => {
  const home = modeHome('full');
  assert.equal(run(home, LONG_BASH).updatedInput.timeout, 120000);
  assert.equal(run(home, LOW_BUILDER).permissionDecision, 'deny');
  assert.match(run(home, NO_MODEL).additionalContext, /^agent-guard: bossy:builder call has no model/m);
});

test('a session marked by orchestrate acts as full while the global mode stays off', () => {
  const home = modeHome('off');
  fs.mkdirSync(path.join(home, '.claude/bossy/sessions'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude/bossy/sessions/marked'), '');
  assert.equal(run(home, LONG_BASH, 'marked').updatedInput.timeout, 120000);
  assert.match(run(home, NO_MODEL, 'marked').additionalContext, /no model/);
  assert.deepEqual(run(home, NO_MODEL, 'other'), {});
  assert.equal(fs.readFileSync(path.join(home, '.claude/bossy/mode'), 'utf8').trim(), 'off');
});

test('another tool is left alone in mode full', () => {
  assert.deepEqual(run(modeHome('full'), { tool_name: 'Read', tool_input: { file_path: '/a' } }), {});
});
