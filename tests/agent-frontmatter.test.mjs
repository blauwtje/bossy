import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAgentFrontmatter } from '../scripts/checks/agent-frontmatter.mjs';
import { createRepository } from '../scripts/lib/repository.mjs';
import { checkOutcome } from './check-outcome.mjs';
import { REPOSITORY_ROOT } from './harness.mjs';

const REPLY = 'The reply is at most 2,000 tokens; anything longer goes to the file the lead names.';
const ORCHESTRATOR = `${REPLY}\nEvery message to the user uses one language all session.\nIntern is haiku, Junior is sonnet, Senior is opus.`;

const GOOD = {
  name: 'demo',
  description: '"Does one job."',
  tools: 'Read, Bash',
  model: 'sonnet',
  color: 'purple',
  effort: 'medium',
  maxTurns: '60'
};

function agent(changes = {}, body = REPLY) {
  const fields = { ...GOOD, ...changes };
  const lines = Object.entries(fields).filter(([, value]) => value !== null).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join('\n')}\n---\n# Demo\n${body}\n`;
}

const outcome = (files) => checkOutcome(checkAgentFrontmatter, files);

const BOSS = { name: 'boss', tools: 'Agent(bossy:demo, bossy:other), Read, Glob, Grep' };

function team(boss = {}, worker = {}) {
  return outcome({
    'agents/boss.md': agent({ ...BOSS, ...boss }),
    'agents/demo.md': agent(worker),
    'agents/other.md': agent({ name: 'other' })
  });
}

test('a documented team passes with each kind of model', () => {
  for (const model of ['sonnet', 'fable', 'claude-sonnet-5-5']) {
    const result = team({}, { model });
    assert.equal(result.ok, true, result.detail);
  }
});

const BAD = {
  'a model outside the list': [{}, { model: 'gpt-4' }, /model must be/],
  'a bare claude- model': [{}, { model: 'claude-' }, /model must be/],
  'no model': [{}, { model: null }, /model is required/],
  'model inherit': [{}, { model: 'inherit' }, /model must not be inherit/],
  'no tools line': [{}, { tools: null }, /tools is required/],
  'an effort outside the list': [{}, { effort: 'ultra' }, /effort must be one of/],
  'effort xhigh': [{}, { effort: 'xhigh' }, /effort must be one of/],
  'effort max': [{}, { effort: 'max' }, /effort must be one of/],
  'a color outside the list': [{}, { color: 'magenta' }, /color must be one of/],
  'a missing color': [{}, { color: null }, /color must be one of/],
  'a non-numeric maxTurns': [{}, { maxTurns: 'lots' }, /maxTurns must be a positive integer/],
  'a zero maxTurns': [{}, { maxTurns: '0' }, /maxTurns must be a positive integer/],
  'a fractional maxTurns': [{}, { maxTurns: '2.5' }, /maxTurns must be a positive integer/],
  'a misspelled field': [{}, { colour: 'red' }, /unknown field colour/],
  'a missing name': [{}, { name: null }, /missing name/],
  'a missing description': [{}, { description: null }, /missing description/],
  'a name holding a colon': [{}, { name: 'a:b' }, /name must not hold a colon/],
  'a name starting with a dash': [{}, { name: '-a' }, /name must not hold a colon/],
  'a name over 256 characters': [{}, { name: 'a'.repeat(257) }, /name is over 256 characters/],
  'a bare Agent tool': [{ tools: 'Agent, Read' }, {}, /Agent only as Agent\(<names>\)/],
  'a bare Task tool': [{ tools: 'Task, Read' }, {}, /Agent only as Agent\(<names>\)/],
  'an Agent name without the bossy: prefix': [{ tools: 'Agent(demo), Read' }, {}, /Agent\(demo\) must name bossy:<agent>/],
  'an Agent name of no agent': [{ tools: 'Agent(bossy:ghost), Read' }, {}, /Agent\(bossy:ghost\) names no agent in agents\//],
  'a Task name of no agent': [{ tools: 'Task(bossy:ghost), Read' }, {}, /names no agent in agents\//],
  'an Agent holder with WebFetch': [{ tools: 'Agent(bossy:demo), Read, WebFetch' }, {}, /Agent holder must not have WebFetch/],
  'a listed agent that holds Agent': [{}, { tools: 'Agent(bossy:boss), Read' }, /demo is listed in an Agent\(\.\.\.\) list and must not hold Agent/]
};

for (const [label, [boss, worker, pattern]] of Object.entries(BAD)) {
  test(`fails ${label}`, () => {
    const result = team(boss, worker);
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

test('the orchestrator may hold Edit, Write, Bash, EnterWorktree and Skill', () => {
  const result = outcome({
    'agents/orchestrator.md': agent({ name: 'orchestrator', tools: 'Agent(bossy:demo), Read, Edit, Write, Bash, EnterWorktree, Skill' }, ORCHESTRATOR),
    'agents/demo.md': agent()
  });
  assert.equal(result.ok, true, result.detail);
});

test('a repeated key fails, naming it', () => {
  const result = outcome({ 'agents/demo.md': agent().replace('color: purple', 'color: purple\ncolor: red') });
  assert.equal(result.ok, false);
  assert.match(result.detail, /duplicate frontmatter key: color/);
});

const orchestrator = (body) => outcome({
  'agents/orchestrator.md': agent({ name: 'orchestrator' }, body),
  'skills/a/SKILL.md': '---\nname: a\n---\ntext'
});

test('an agent without the 2,000-token cap fails and names the file', () => {
  const result = outcome({ 'agents/demo.md': agent({}, 'Reply with the file path.') });
  assert.match(result.detail, /agents\/demo\.md lacks the 2,000-token reply cap with the file rule/);
});

test('a cap without the file rule fails', () => {
  const result = outcome({ 'agents/demo.md': agent({}, 'The reply is at most 2,000 tokens.') });
  assert.equal(result.ok, false);
});

test('an orchestrator without the one-language rule fails', () => {
  const result = orchestrator(`${REPLY}\nIntern, Junior, Senior.`);
  assert.match(result.detail, /agents\/orchestrator\.md lacks the one-language rule/);
});

test('an orchestrator without the Intern, Junior and Senior mapping fails', () => {
  const result = orchestrator(`${REPLY}\nOne language only.`);
  assert.match(result.detail, /agents\/orchestrator\.md lacks the tier names Intern, Junior and Senior/);
});

test('an orchestrator with the language rule and the tier names passes', () => {
  const result = orchestrator(ORCHESTRATOR);
  assert.equal(result.ok, true, result.detail);
});

test('the word Engineer as a tier name fails in an agent and in a skill', () => {
  const agentResult = orchestrator(`${ORCHESTRATOR}\nEngineer is sonnet.`);
  assert.match(agentResult.detail, /agents\/orchestrator\.md names the tier Engineer/);
  const skill = outcome({ 'agents/demo.md': agent(), 'skills/a/SKILL.md': 'Send it to the Engineer.' });
  assert.match(skill.detail, /skills\/a\/SKILL\.md names the tier Engineer/);
});

test('a tree with no agent files fails', () => {
  const result = outcome({ 'skills/a/SKILL.md': 'text' });
  assert.match(result.detail, /inspected nothing/);
});

test('the checked-in agents and skills pass', () => {
  let outcomeValue;
  checkAgentFrontmatter({ assert: (ok, name, details) => { outcomeValue = ok ? 'ok' : details.fail; } }, createRepository(REPOSITORY_ROOT));
  assert.equal(outcomeValue, 'ok');
});
