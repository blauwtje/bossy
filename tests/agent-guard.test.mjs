import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { guardAgent } from '../scripts/hooks/agent-guard.mjs';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { modeHome, REPOSITORY_ROOT, tempDir } from './harness.mjs';

const HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/pre-tool.mjs');
const HOME = modeHome('full');
const GOOD_PROMPT = 'Goal: fix it. **Reply:** /tmp/x/task.md, at most 2,000 tokens.';
const FIND_PROMPT = 'Goal: find it. **Reply:** /tmp/x/task.md, at most 2,000 tokens.';

const eventOf = (toolInput, sessionId = 's1') => JSON.stringify({ session_id: sessionId, cwd: '/tmp', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: toolInput });
const call = (more) => ({ subagent_type: 'bossy:builder', description: 'Build it', prompt: GOOD_PROMPT, model: 'sonnet', effort: 'high', ...more });
const find = (more) => call({ subagent_type: 'bossy:researcher', description: 'Find it', prompt: FIND_PROMPT, ...more });

function guard(toolInput, tmp = tempDir('agent-guard-tmp-'), sessionId = 's1') {
  const result = spawnSync(process.execPath, [HOOK], { input: eventOf(toolInput, sessionId), encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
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

test('a reviewer below opus passes silently, because diff-scope picks its pair from the risk of the diff', () => {
  const review = { subagent_type: 'bossy:reviewer', description: 'Review the diff', prompt: 'Review the diff for bugs. **Reply:** at most 2,000 tokens.' };
  for (const effort of ['low', 'medium', 'high']) assert.equal(guard(call({ ...review, model: 'sonnet', effort })), '');
});

test('a call to any other agent gets no route advice', () => {
  for (const subagentType of ['general-purpose', 'Explore', 'other:builder', undefined]) {
    assert.equal(guard(call({ subagent_type: subagentType, model: undefined, effort: 'ultra', description: 'Find it', prompt: 'x' })), '');
  }
});

test('a bossy call without a model or effort, or with a pair off the route ladder, gets one advisory naming it', () => {
  assert.match(guard(call({ model: undefined })), /^agent-guard: bossy:builder call has no model; pass the model and effort that bossy route \(build, diagnose\), bossy diff-scope \(reviewer\) or bossy route-memory pick \(other kinds\) gives\.$/m);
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
    const child = spawn(process.execPath, [HOOK], { env: { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, TMP: tmp, TEMP: tmp } });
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
  const pick = { kind: 'Build a task, or write a skill, agent or doc', domain: 'frontend' };
  fs.writeFileSync(path.join(tmp, 'bossy', 'route-recent-' + keyOf(fs.realpathSync('/tmp')) + '.json'), JSON.stringify([{ ...pick, at: new Date().toISOString() }]));
  guard(call(), tmp);
  const launches = JSON.parse(fs.readFileSync(path.join(tmp, 'bossy', 'route-launches-' + keyOf('s1') + '.json'), 'utf8'));
  assert.deepEqual(launches.map(({ at, ...launch }) => launch), [{ subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build it', pick }]);
});

function decide(toolInput, env = {}) {
  const tmp = tempDir('agent-guard-tmp-');
  const result = spawnSync(process.execPath, [HOOK], { input: eventOf(toolInput), encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, TMP: tmp, TEMP: tmp, ...env } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
}

function assertNames(text, { agent, run, floor, relaunch }) {
  assert.ok(text.includes(agent + ' would run ' + run), text);
  assert.match(text, new RegExp('(?:floor|Model field) (?:is )?' + floor + '\\b'));
  assert.match(text, new RegExp('[Rr]elaunch with (?:model )?' + relaunch.replace('/', '(?:/| and effort )') + ' or (?:higher|stronger)\\.'));
}

function assertDeny(output, names) {
  assert.equal(output.permissionDecision, 'deny');
  assertNames(output.permissionDecisionReason, names);
}

function assertAdvice(output, names) {
  assert.equal(output.permissionDecision, undefined);
  assertNames(output.additionalContext, names);
}

test('a damaged log line is named on stderr and does not change the decision of the hook', () => {
  const log = path.join(tempDir('agent-guard-log-'), 'outcomes.jsonl');
  const floor = { date: new Date().toISOString().slice(0, 10), agent: 'general-purpose', work: 'build', model: 'opus', effort: 'medium', outcome: 'user-floor' };
  const launch = (text) => {
    fs.writeFileSync(log, text);
    const tmp = tempDir('agent-guard-tmp-');
    return spawnSync(process.execPath, [HOOK], { input: eventOf(call({ subagent_type: 'general-purpose', model: 'sonnet' })), encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, BOSSY_ROUTE_MEMORY: log } });
  };
  const healthy = launch(JSON.stringify(floor) + '\n');
  const damaged = launch('{"outcome":"user-fl\n' + JSON.stringify(floor) + '\n');
  assert.equal(JSON.parse(healthy.stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(damaged.status, 0);
  assert.equal(damaged.stdout, healthy.stdout);
  assert.equal(damaged.stderr, log + ' line 1 is not a log entry and is skipped\n');
});

test('a deny below a structural or plan floor names the agent, its run, the floor and the relaunch pair', () => {
  assertDeny(decide(call({ model: 'haiku', effort: 'low' })), { agent: 'bossy:builder', run: 'haiku/low', floor: 'sonnet/low', relaunch: 'sonnet' });
  assertDeny(decide(call({ subagent_type: 'bossy:checker', model: 'sonnet', effort: 'high' })), { agent: 'bossy:checker', run: 'sonnet/high', floor: 'opus/medium', relaunch: 'opus/medium' });
  assertDeny(decide(call({ subagent_type: 'Plan', model: 'opus', effort: 'low' })), { agent: 'Plan', run: 'opus/low', floor: 'opus/medium', relaunch: 'opus/medium' });
  const plan = path.join(tempDir('agent-guard-plan-'), 'plan.md');
  fs.writeFileSync(plan, '# Plan\n\n### Task 4: build the cards\nModel: opus high\n');
  assertDeny(decide(call({ prompt: 'Plan: ' + plan + ', Task 4. ' + GOOD_PROMPT })), { agent: 'bossy:builder', run: 'sonnet/high', floor: 'opus/high', relaunch: 'opus/high' });
});

test('advice below a soft user floor or a work floor names the same values and does not deny', () => {
  const log = path.join(tempDir('agent-guard-log-'), 'outcomes.jsonl');
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(log, JSON.stringify({ outcome: 'user-floor', date: today, agent: 'bossy:builder', work: 'build', model: 'opus', effort: 'high', description: 'Build other cards' }) + '\n');
  assertAdvice(decide(call(), { BOSSY_ROUTE_MEMORY: log }), { agent: 'bossy:builder', run: 'sonnet/high', floor: 'opus/high', relaunch: 'opus/high' });
  assertAdvice(decide({ subagent_type: 'general-purpose', description: 'Review the diff', prompt: 'Review it.', model: 'sonnet', effort: 'high' }), { agent: 'general-purpose', run: 'sonnet/high', floor: 'opus/medium', relaunch: 'opus/medium' });
  assertAdvice(decide({ subagent_type: 'general-purpose', description: 'Fix the bug', prompt: 'Fix it.', model: 'haiku', effort: 'low' }), { agent: 'general-purpose', run: 'haiku/low', floor: 'sonnet/low', relaunch: 'sonnet' });
});

const TYPO_SIGNALS = ['Build a task, or write a skill, agent or doc', 'docs', 'mechanical'];

function routedLaunch({ routeArgs, callMore = {} }) {
  const tmp = tempDir('agent-guard-tmp-');
  const checkout = fs.realpathSync(tempDir('agent-guard-checkout-'));
  const env = { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, TMP: tmp, TEMP: tmp, BOSSY_ROUTE_MEMORY: path.join(tmp, 'none.jsonl') };
  if (routeArgs) {
    const routed = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...routeArgs], { cwd: checkout, encoding: 'utf8', env });
    assert.equal(routed.status, 0, routed.stderr);
  }
  const event = JSON.stringify({ session_id: 's1', cwd: checkout, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: call({ model: 'haiku', effort: 'low', ...callMore }) });
  const result = spawnSync(process.execPath, [HOOK], { input: event, encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
}

test('a haiku builder passes when route.mjs routed haiku for its checkout', () => {
  assert.deepEqual(routedLaunch({ routeArgs: TYPO_SIGNALS }), {});
});

test('a haiku builder is denied without a route file or when the route named another model', () => {
  assert.equal(routedLaunch({}).permissionDecision, 'deny');
  const other = routedLaunch({ routeArgs: ['Build a task, or write a skill, agent or doc', 'backend', 'unknown-cause'] });
  assert.equal(other.permissionDecision, 'deny');
  assert.match(other.permissionDecisionReason, /below the build floor sonnet\/low/);
});

function routedCheckout() {
  const tmp = tempDir('agent-guard-tmp-');
  const checkout = fs.realpathSync(tempDir('agent-guard-checkout-'));
  const env = { ...process.env, HOME, USERPROFILE: HOME, TMPDIR: tmp, TMP: tmp, TEMP: tmp, BOSSY_ROUTE_MEMORY: path.join(tmp, 'none.jsonl') };
  const routeFile = path.join(tmp, 'bossy', 'route-recent-' + keyOf(checkout) + '.json');
  const script = (name, args) => spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts', name), ...args], { cwd: checkout, encoding: 'utf8', env });
  const route = (args) => script('route.mjs', args);
  const pick = (...args) => script('route-memory.mjs', ['pick', ...args]);
  const launch = (callMore = {}) => {
    const event = JSON.stringify({ session_id: 's1', cwd: checkout, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: call({ model: 'haiku', effort: 'low', ...callMore }) });
    const result = spawnSync(process.execPath, [HOOK], { input: event, encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
  };
  return { route, pick, launch, routeFile };
}

const SONNET_SIGNALS = [TYPO_SIGNALS[0], 'backend', 'unknown-cause'];

test('a haiku route still allows its builder after another task is routed to sonnet', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  assert.equal(checkout.route(SONNET_SIGNALS).status, 0);
  assert.deepEqual(checkout.launch(), {});
});

test('two haiku routes allow two haiku builder launches and no third', () => {
  const checkout = routedCheckout();
  for (let count = 0; count < 2; count += 1) assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  assert.deepEqual([checkout.launch(), checkout.launch()], [{}, {}]);
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('one haiku route allows one haiku builder launch', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  assert.deepEqual(checkout.launch(), {});
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a haiku launch that its plan task allows leaves the haiku route for the routed builder', () => {
  const checkout = routedCheckout();
  const plan = path.join(tempDir('agent-guard-plan-'), 'plan.md');
  fs.writeFileSync(plan, '# Plan\n\n### Task 2: fix the docs\nModel: haiku low R4\n');
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  assert.deepEqual(checkout.launch({ prompt: 'Plan: ' + plan + ', Task 2. ' + GOOD_PROMPT }), {});
  assert.deepEqual(checkout.launch(), {});
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a haiku builder is denied while the route list stays locked', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  fs.mkdirSync(checkout.routeFile + '.lock');
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a haiku route older than 30 minutes no longer allows a haiku builder', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  const [routed] = JSON.parse(fs.readFileSync(checkout.routeFile, 'utf8'));
  fs.writeFileSync(checkout.routeFile, JSON.stringify([{ ...routed, at: new Date(Date.now() - 31 * 60000).toISOString() }]));
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a haiku route without a time does not allow a haiku builder', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  const [{ at, ...routed }] = JSON.parse(fs.readFileSync(checkout.routeFile, 'utf8'));
  fs.writeFileSync(checkout.routeFile, JSON.stringify([routed]));
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a failed route call after a haiku route does not allow a haiku builder', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.route(TYPO_SIGNALS).status, 0);
  assert.equal(checkout.route([...TYPO_SIGNALS, 'money']).status, 1);
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a haiku pick for a researcher does not allow a haiku builder', () => {
  const checkout = routedCheckout();
  assert.equal(checkout.pick('Find a file or a fact', 'docs', '1').stdout, 'haiku medium\n');
  assert.equal(checkout.launch().permissionDecision, 'deny');
});

test('a sonnet low builder stays allowed', () => {
  assert.equal(decide(call({ model: 'sonnet', effort: 'low' })).permissionDecision, undefined);
});

test('broken input never blocks', () => {
  for (const input of ['', '{', '[]', JSON.stringify({ tool_name: 'Agent' }), JSON.stringify({ tool_name: 'Agent', tool_input: 'text' })]) {
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env: { ...process.env, HOME, USERPROFILE: HOME } });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
  }
});

test('without advice the guard still denies but adds no text', () => {
  const event = (toolInput) => ({ session_id: 's1', cwd: '/tmp', tool_name: 'Agent', tool_input: toolInput });
  assert.equal(guardAgent(event(call({ model: undefined })), { advise: false }), null);
  assert.equal(guardAgent(event(call({ model: 'haiku', effort: 'low' })), { advise: false }).json.hookSpecificOutput.permissionDecision, 'deny');
});

function planHaiku(modelLine) {
  const plan = path.join(tempDir('agent-guard-plan-'), 'plan.md');
  fs.writeFileSync(plan, '# Plan\n\n### Task 2: fix the docs\n' + modelLine + '\n');
  return decide(call({ model: 'haiku', effort: 'low', prompt: 'Plan: ' + plan + ', Task 2. ' + GOOD_PROMPT }));
}

test('a plan Model field with a haiku rule lets a haiku builder through (Decision 17)', () => {
  assert.deepEqual(planHaiku('Model: haiku low R4'), {});
});

test('a plan Model field with a non-haiku rule or no rule still denies a haiku builder (Decision 17)', () => {
  assert.equal(planHaiku('Model: haiku low R5').permissionDecision, 'deny');
  assert.equal(planHaiku('Model: haiku low').permissionDecision, 'deny');
});
