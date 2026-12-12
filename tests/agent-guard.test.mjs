import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/agent-guard.mjs');
const GOOD_PROMPT = 'Goal: fix it. **Reply:** /tmp/x/task.md, at most 2,000 tokens.';
const FIND_PROMPT = 'Goal: find it. **Reply:** /tmp/x/task.md, at most 2,000 tokens.';

const eventOf = (toolInput, sessionId = 's1') => JSON.stringify({ session_id: sessionId, cwd: '/tmp', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: toolInput });
const call = (more) => ({ subagent_type: 'bossy:builder', description: 'Build it', prompt: GOOD_PROMPT, model: 'sonnet', effort: 'high', ...more });
const find = (more) => call({ subagent_type: 'bossy:researcher', description: 'Find it', prompt: FIND_PROMPT, ...more });

function guard(toolInput, tmp = tempDir('agent-guard-tmp-'), sessionId = 's1') {
  const result = spawnSync(process.execPath, [HOOK], { input: eventOf(toolInput, sessionId), encoding: 'utf8', env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  if (!result.stdout) return '';
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.deepEqual(Object.keys(output).sort(), ['additionalContext', 'hookEventName']);
  assert.equal(output.hookEventName, 'PreToolUse');
  return output.additionalContext;
}

test('a bossy call with a route pair and a reply budget passes silently', () => {
  for (const [model, effort] of [['haiku', 'low'], ['sonnet', 'high'], ['opus', 'xhigh'], ['fable', 'high'], ['opus', 'max']]) {
    assert.equal(guard((model === 'haiku' ? find : call)({ model, effort })), '');
  }
});

test('a call to any other agent gets no route advice', () => {
  for (const subagentType of ['general-purpose', 'Explore', 'other:builder', undefined]) {
    assert.equal(guard(call({ subagent_type: subagentType, model: undefined, effort: 'ultra', description: 'Find it', prompt: 'x' })), '');
  }
});

test('a bossy call without a model or effort, or with a pair off the route ladder, gets one advisory naming it', () => {
  assert.match(guard(call({ model: undefined })), /^agent-guard: bossy:builder call has no model; pass model and effort from the ## Route table\.$/m);
  assert.match(guard(call({ subagent_type: 'bossy:unknown', effort: undefined })), /^agent-guard: bossy:unknown call has no effort;/m);
  assert.match(guard(call({ model: 'sonnet', effort: 'xhigh' })), /^agent-guard: bossy:builder call runs sonnet at xhigh, which is not a route pair; sonnet takes low, medium, high\.$/m);
  assert.match(guard(find({ model: 'gpt', effort: 'high' })), /runs gpt at high, which is not a route pair; models are haiku, sonnet, opus\./);
});

test('a bossy brief without a reply budget gets the budget line', () => {
  assert.match(guard(call({ prompt: 'Goal: fix it.' })), /^agent-guard: bossy:builder brief has no \*\*Reply:\*\* line; give the reply file and at most 2,000 tokens\.$/m);
});

test('a parallel batch in one session gets one advisory, and the window reopens after 5 seconds', async () => {
  const tmp = tempDir('agent-guard-tmp-');
  const runs = Array.from({ length: 6 }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, [HOOK], { env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
    let stdout = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.on('exit', () => resolve(stdout));
    child.stdin.end(eventOf(call({ model: undefined })));
  }));
  assert.equal((await Promise.all(runs)).filter(Boolean).length, 1);
  assert.equal(guard(call({ model: undefined }), tmp, 'other session') === '', false);
  const stamp = fs.readdirSync(path.join(tmp, 'bossy')).find((name) => name.startsWith('agent-guard-') && !name.includes('other'));
  const old = (Date.now() - 6000) / 1000;
  for (const name of fs.readdirSync(path.join(tmp, 'bossy'))) fs.utimesSync(path.join(tmp, 'bossy', name), old, old);
  assert.ok(stamp);
  assert.notEqual(guard(call({ model: undefined }), tmp), '');
});

test('an allowed launch is recorded with the last route pick of its folder', () => {
  const tmp = tempDir('agent-guard-tmp-');
  fs.mkdirSync(path.join(tmp, 'bossy'), { recursive: true });
  const pick = { kind: 'Build a task, or write a skill, agent or doc', domain: 'frontend', judgment: 'no' };
  fs.writeFileSync(path.join(tmp, 'bossy', 'route-last-pick-' + keyOf(fs.realpathSync('/tmp')) + '.json'), JSON.stringify(pick));
  guard(call(), tmp);
  const launches = JSON.parse(fs.readFileSync(path.join(tmp, 'bossy', 'route-launches-' + keyOf('s1') + '.json'), 'utf8'));
  assert.deepEqual(launches.map(({ at, ...launch }) => launch), [{ subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build it', pick }]);
});

test('broken input never blocks', () => {
  for (const input of ['', '{', '[]', JSON.stringify({ tool_name: 'Agent' }), JSON.stringify({ tool_name: 'Agent', tool_input: 'text' })]) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
  }
});
