import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAgentFrontmatter } from '../scripts/checks/agent-frontmatter.mjs';
import { checkOutcome } from './check-outcome.mjs';

const GOOD = {
  name: 'demo',
  description: '"Does one job."',
  tools: 'Read, Bash',
  model: 'sonnet',
  color: 'purple',
  effort: 'medium',
  maxTurns: '60'
};

function agent(changes = {}) {
  const fields = { ...GOOD, ...changes };
  const lines = Object.entries(fields).filter(([, value]) => value !== null).map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join('\n')}\n---\n# Demo\n`;
}

const outcome = (files) => checkOutcome(checkAgentFrontmatter, files);

const BOSS = { name: 'boss', tools: 'Agent(exo:demo, exo:other), Read, Glob, Grep' };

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
  'an Agent name without the exo: prefix': [{ tools: 'Agent(demo), Read' }, {}, /Agent\(demo\) must name exo:<agent>/],
  'an Agent name of no agent': [{ tools: 'Agent(exo:ghost), Read' }, {}, /Agent\(exo:ghost\) names no agent in agents\//],
  'a Task name of no agent': [{ tools: 'Task(exo:ghost), Read' }, {}, /names no agent in agents\//],
  'an Agent holder with Edit': [{ tools: 'Agent(exo:demo), Read, Edit' }, {}, /Agent holder must not have Edit/],
  'an Agent holder with Write': [{ tools: 'Agent(exo:demo), Read, Write' }, {}, /Agent holder must not have Write/],
  'a listed agent that holds Agent': [{}, { tools: 'Agent(exo:boss), Read' }, /demo is listed in an Agent\(\.\.\.\) list and must not hold Agent/]
};

for (const [label, [boss, worker, pattern]] of Object.entries(BAD)) {
  test(`fails ${label}`, () => {
    const result = team(boss, worker);
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

test('the orchestrator may not hold Edit', () => {
  const result = outcome({
    'agents/orchestrator.md': agent({ name: 'orchestrator', tools: 'Agent(exo:demo), Read, Edit' }),
    'agents/demo.md': agent()
  });
  assert.equal(result.ok, false);
  assert.match(result.detail, /Agent holder must not have Edit/);
});

test('a repeated key fails, naming it', () => {
  const result = outcome({ 'agents/demo.md': agent().replace('color: purple', 'color: purple\ncolor: red') });
  assert.equal(result.ok, false);
  assert.match(result.detail, /duplicate frontmatter key: color/);
});

test('an output style with a misspelled key fails', () => {
  const style = '---\nname: x\ndescription: y\nkeep-coding-instruction: true\n---\nBody\n';
  const result = outcome({ 'output-styles/x.md': style });
  assert.equal(result.ok, false);
  assert.match(result.detail, /unknown field keep-coding-instruction/);
});

test('an output style with the documented keys passes', () => {
  const style = '---\nname: x\ndescription: y\nkeep-coding-instructions: true\nforce-for-plugin: false\n---\nBody\n';
  const result = outcome({ 'output-styles/x.md': style });
  assert.equal(result.ok, true, result.detail);
});
