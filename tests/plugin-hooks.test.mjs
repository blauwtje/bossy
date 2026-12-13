import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { checkPluginHooks } from '../scripts/checks/plugin-hooks.mjs';
import { checkOutcome } from './check-outcome.mjs';
import { REPOSITORY_ROOT } from './harness.mjs';

const execHook = (script, timeout) => ({ type: 'command', command: 'node', args: [`\${CLAUDE_PLUGIN_ROOT}/${script}`], timeout, onFailure: 'continue' });
const TOOL_HOOK = execHook('scripts/hooks/pre-tool.mjs', 10);
const PROMPT_HOOK = execHook('scripts/hooks/route-correction.mjs', 5);
const hooksFile = ({ toolHook = TOOL_HOOK, matcher = 'Bash|Agent', promptHook = PROMPT_HOOK, extra = {} } = {}) => JSON.stringify({
  hooks: {
    ...(promptHook ? { UserPromptSubmit: [{ hooks: [promptHook] }] } : {}),
    ...(toolHook ? { PreToolUse: [{ matcher, hooks: [toolHook] }] } : {}),
    ...extra
  }
});
const SCRIPT_FILE = Object.fromEntries(['pre-tool', 'route-correction', 'other'].map((name) => [`scripts/hooks/${name}.mjs`, '// hook\n']));
const checkHooks = (files) => checkOutcome(checkPluginHooks, files);

test('a hooks file with the two registrations in exec form passes', () => {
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
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ toolHook: execHook('scripts/hooks/gone.mjs', 10) }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /scripts\/hooks\/gone\.mjs, which does not exist/);
});

test('a hook run through a shell fails, since Windows without Git Bash cannot run it', () => {
  const shellHook = { type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/scripts/hooks/pre-tool.mjs"', timeout: 10 };
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ toolHook: shellHook }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /PreToolUse hook runs a shell command; give "command": "node" and the script in "args"/);
});

test('a hook timeout over 600 seconds fails, since the unit is seconds', () => {
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ toolHook: execHook('scripts/hooks/pre-tool.mjs', 10000) }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /hooks\/hooks\.json: a PreToolUse hook has timeout 10000, over 600 seconds; give the timeout in seconds/);
  const limit = checkHooks({ 'hooks/hooks.json': hooksFile({ toolHook: execHook('scripts/hooks/pre-tool.mjs', 600) }), ...SCRIPT_FILE });
  assert.equal(limit.ok, true, limit.detail);
});

test('a missing, relative or wrongly matched registration fails', () => {
  const relative = { type: 'command', command: 'node', args: ['scripts/hooks/pre-tool.mjs'] };
  for (const [hooks, pattern] of [
    [hooksFile({ toolHook: null }), /no PreToolUse hook for Bash\|Agent runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/pre-tool\.mjs/],
    [hooksFile({ toolHook: relative }), /no PreToolUse hook for Bash\|Agent runs/],
    [hooksFile({ matcher: 'Bash' }), /no PreToolUse hook for Bash\|Agent runs/],
    [hooksFile({ matcher: '*' }), /no PreToolUse hook for Bash\|Agent runs/],
    [hooksFile({ promptHook: null }), /no UserPromptSubmit hook runs \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hooks\/route-correction\.mjs/]
  ]) {
    const result = checkHooks({ 'hooks/hooks.json': hooks, ...SCRIPT_FILE });
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  }
});

test('any registration beyond the two fails', () => {
  const extra = { SessionStart: [{ hooks: [execHook('scripts/hooks/other.mjs', 5)] }] };
  const result = checkHooks({ 'hooks/hooks.json': hooksFile({ extra }), ...SCRIPT_FILE });
  assert.equal(result.ok, false);
  assert.match(result.detail, /registers 3 hooks; bossy registers exactly 2/);
});
