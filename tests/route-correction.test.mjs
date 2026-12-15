import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { modeHome, REPOSITORY_ROOT, tempDir } from './harness.mjs';

const CORRECTION_HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/route-correction.mjs');
const GUARD_HOOK = path.join(REPOSITORY_ROOT, 'scripts/hooks/pre-tool.mjs');
const BUILD = 'Build a task, or write a skill, agent or doc';
const REPLY = '**Reply:** /tmp/x/task.md, at most 2,000 tokens.';

function sandbox(mode = 'full') {
  const root = tempDir('route-correction-');
  const tmp = path.join(root, 'tmp');
  fs.mkdirSync(tmp);
  const home = modeHome(mode);
  const env = { ...process.env, HOME: home, USERPROFILE: home, TMPDIR: tmp, TMP: tmp, TEMP: tmp, BOSSY_ROUTE_MEMORY: path.join(root, 'outcomes.jsonl') };
  const run = (file, event) => {
    const result = spawnSync(process.execPath, [file], { cwd: root, input: JSON.stringify({ session_id: 's1', cwd: root, ...event }), encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : {};
  };
  return {
    pickState: (pick) => {
      fs.mkdirSync(path.join(tmp, 'bossy'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'bossy', 'route-recent-' + keyOf(fs.realpathSync(root)) + '.json'), JSON.stringify([{ ...pick, at: new Date().toISOString() }]));
    },
    route: (...args) => assert.equal(spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...args], { cwd: root, encoding: 'utf8', env }).status, 0),
    launch: (call) => run(GUARD_HOOK, { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: call }),
    say: (prompt) => run(CORRECTION_HOOK, { hook_event_name: 'UserPromptSubmit', prompt }),
    entries: () => {
      const file = env.BOSSY_ROUTE_MEMORY;
      return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
    }
  };
}

const builder = { subagent_type: 'bossy:builder', model: 'sonnet', effort: 'high', description: 'Build cards', prompt: REPLY + ' Build the cards.' };
const polish = (description, model = 'sonnet') => ({ subagent_type: 'general-purpose', model, description, prompt: 'Polish the copy.' });

test('a correction to a stronger model of a picked bossy launch records a kind floor and says so', () => {
  const box = sandbox();
  box.pickState({ kind: BUILD, domain: 'frontend', judgment: 'no' });
  box.launch(builder);
  const output = box.say('waarom sonnet? dit is designwerk, gebruik opus');
  assert.match(output.additionalContext, /^route-correction: user floor opus for "Build a task, or write a skill, agent or doc" in frontend saved to .+ for 90 days\.$/);
  assert.deepEqual(box.entries().map(({ kind, domain, model, effort, outcome }) => ({ kind, domain, model, effort, outcome })), [{ kind: BUILD, domain: 'frontend', model: 'opus', effort: undefined, outcome: 'user-floor' }]);
});

test('with two routed tasks a correction records the domain of the launch it names', () => {
  const box = sandbox();
  box.route(BUILD, 'docs', 'mechanical');
  box.route(BUILD, 'tests');
  box.launch({ ...builder, model: 'haiku', effort: 'low', description: 'Fix glossary page' });
  box.launch({ ...builder, effort: 'low', description: 'Write cart tests' });
  box.say('use opus high for the glossary page');
  assert.deepEqual(box.entries().map(({ kind, domain, model, effort }) => ({ kind, domain, model, effort })), [{ kind: BUILD, domain: 'docs', model: 'opus', effort: 'high' }]);
});

test('a launch that fits two routed tasks records no kind floor', () => {
  const box = sandbox();
  box.route(BUILD, 'docs');
  box.route(BUILD, 'tests');
  box.launch({ ...builder, effort: 'low', description: 'Fix glossary page' });
  box.launch({ ...builder, effort: 'low', description: 'Write cart tests' });
  box.say('use opus high for the glossary page');
  assert.deepEqual(box.entries().map(({ agent, work, kind, domain }) => ({ agent, work, kind, domain })), [{ agent: 'bossy:builder', work: 'fix', kind: undefined, domain: undefined }]);
});

test('the route of a finished task does not hide the domain of the next launch', () => {
  const box = sandbox();
  box.route(BUILD, 'docs');
  box.launch({ ...builder, effort: 'low', description: 'Fix glossary page' });
  box.route(BUILD, 'frontend');
  box.launch({ ...builder, effort: 'low', description: 'Build cards' });
  box.say('Dat had opus moeten zijn.');
  assert.deepEqual(box.entries().map(({ kind, domain, model }) => ({ kind, domain, model })), [{ kind: BUILD, domain: 'frontend', model: 'opus' }]);
});

test('after two launches that fit each other\'s route, neither records a kind and the next routed launch does', () => {
  const box = sandbox();
  box.route(BUILD, 'docs');
  box.route(BUILD, 'tests');
  box.launch({ ...builder, effort: 'low', description: 'Write cart tests' });
  box.launch({ ...builder, effort: 'low', description: 'Fix glossary page' });
  box.route(BUILD, 'frontend');
  box.launch({ ...builder, effort: 'low', description: 'Build cards' });
  box.say('use opus high for the glossary page');
  box.say('use opus high for the cards');
  assert.deepEqual(box.entries().map(({ work, domain }) => ({ work, domain })), [{ work: 'fix', domain: undefined }, { work: undefined, domain: 'frontend' }]);
});

test('a correction of a launch without a pick records an agent floor on the first description word', () => {
  const box = sandbox();
  box.launch(polish('Polish landing copy'));
  box.say('dat had opus moeten zijn');
  assert.deepEqual(box.entries().map(({ agent, work, model }) => ({ agent, work, model })), [{ agent: 'general-purpose', work: 'polish', model: 'opus' }]);
});

test('an effort word with "effort" on the same model records an effort floor', () => {
  const box = sandbox();
  box.launch({ ...builder, model: 'opus', effort: 'medium' });
  box.say('gebruik high effort');
  assert.deepEqual(box.entries().map(({ model, effort }) => ({ model, effort })), [{ model: 'opus', effort: 'high' }]);
});

test('no launch, a weaker model, no cue, a negated name or an equal model records nothing', () => {
  assert.deepEqual(sandbox().say('gebruik opus'), {});
  for (const prompt of ['gebruik haiku', 'de Opus 5.5 bench is klaar, lees RESULTS.md', 'niet opus, sonnet is prima', 'why not use no opus', 'use sonnet']) {
    const box = sandbox();
    box.launch(builder);
    assert.deepEqual(box.say(prompt), {}, prompt);
    assert.deepEqual(box.entries(), [], prompt);
  }
});

test('agent-guard denies the same agent work below a live user floor and allows other work', () => {
  const box = sandbox();
  box.launch(polish('Polish landing copy'));
  box.say('dat had opus moeten zijn');
  assert.equal(box.launch(polish('Polish pricing copy')).permissionDecision, 'deny');
  assert.match(box.launch(polish('Polish pricing copy')).permissionDecisionReason, /general-purpose would run sonnet on "polish" work, below the user floor opus\b.*[Rr]elaunch with (?:model )?opus or higher\./);
  assert.equal(box.launch(polish('Polish pricing copy', 'opus')).permissionDecision, undefined);
  assert.equal(box.launch(polish('Find linter config')).permissionDecision, undefined);
});

test('in mode off or lite a correction records and says nothing', () => {
  for (const mode of ['off', 'lite']) {
    const box = sandbox(mode);
    box.launch(builder);
    assert.deepEqual(box.say('dat had opus moeten zijn'), {}, mode);
    assert.deepEqual(box.entries(), [], mode);
  }
});
