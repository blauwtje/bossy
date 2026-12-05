import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SCRIPT = 'scripts/rules.mjs';
const NOT_INSTALLED = 'exo core rules are not installed or out of date: run /exo:setup\n';
const source = fs.readFileSync(SCRIPT, 'utf8');

function fixture({ git = false } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'exo-rules-')));
  const root = path.join(dir, 'plugin');
  const config = path.join(dir, 'config');
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'rules'));
  fs.writeFileSync(path.join(root, SCRIPT), source);
  fs.writeFileSync(path.join(root, 'rules', 'core.md'), 'CORE-7731\n');
  fs.writeFileSync(path.join(root, 'BASE.md'), 'BASE-4402\n');
  fs.writeFileSync(path.join(root, 'CODE.md'), 'CODE-9158\n');
  if (git) fs.mkdirSync(path.join(root, '.git'));
  const installed = path.join(config, 'rules', 'exo-core.md');
  const run = (...args) => {
    const result = spawnSync(process.execPath, [path.join(root, SCRIPT), ...args], {
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CONFIG_DIR: config },
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  return { root, config, installed, run };
}

test('prints core, base and code rules in order with labels', () => {
  const { root, run } = fixture();
  const out = run();
  assert.ok(out.startsWith(
    `exo core rules, from ${path.join(root, 'rules', 'core.md')}:\nCORE-7731\n` +
    `exo rules, from ${path.join(root, 'BASE.md')}:\nBASE-4402\n` +
    `exo code rules, from ${path.join(root, 'CODE.md')}:\nCODE-9158\n`));
});

test('last line says run /exo:setup when the core file is missing', () => {
  const { run } = fixture();
  assert.ok(run().endsWith(`CODE-9158\n${NOT_INSTALLED}`));
});

test('last line appears when the installed copy differs', () => {
  const { installed, run } = fixture();
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.writeFileSync(installed, 'OLD\n');
  assert.ok(run().endsWith(NOT_INSTALLED));
});

test('no last line when the installed file is current', () => {
  const { installed, run } = fixture();
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.writeFileSync(installed, 'CORE-7731\n');
  const out = run();
  assert.ok(out.endsWith('CODE-9158\n'));
  assert.ok(!out.includes('run /exo:setup'));
});

test('setup copies, not links, when the root holds .git', () => {
  const { installed, run } = fixture({ git: true });
  assert.equal(run('setup'), `${installed} copied\n`);
  assert.ok(!fs.lstatSync(installed).isSymbolicLink());
  assert.ok(!run().includes('run /exo:setup'));
});

test('setup copies when the root holds no .git', () => {
  const { installed, run } = fixture();
  assert.equal(run('setup'), `${installed} copied\n`);
  assert.ok(!fs.lstatSync(installed).isSymbolicLink());
  assert.equal(fs.readFileSync(installed, 'utf8'), 'CORE-7731\n');
});

test('setup replaces an old link and a second setup replaces the first', () => {
  const { root, installed, run } = fixture();
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.symlinkSync(path.join(root, 'rules', 'core.md'), installed);
  assert.equal(run('setup'), `${installed} copied\n`);
  assert.ok(!fs.lstatSync(installed).isSymbolicLink());
  assert.equal(run('setup'), `${installed} copied\n`);
  assert.equal(fs.readFileSync(installed, 'utf8'), 'CORE-7731\n');
});

const LOAD_LINE = '!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`';
const ALLOWED_TOOLS = 'allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")';

test('the skill rules runs the script from its own line and allows only that command', () => {
  const skill = fs.readFileSync('skills/rules/SKILL.md', 'utf8');
  assert.ok(skill.split('\n').includes(LOAD_LINE));
  assert.ok(skill.split('\n').includes(ALLOWED_TOOLS));
  assert.ok(skill.split('\n').includes('user-invocable: false'));
  assert.doesNotMatch(skill, /disable-model-invocation/);
});

for (const agent of ['builder', 'checker', 'researcher']) {
  test(`the agent ${agent} preloads the skill rules on one line`, () => {
    const lines = fs.readFileSync(`agents/${agent}.md`, 'utf8').split('\n');
    assert.ok(lines.slice(0, lines.indexOf('---', 1)).includes('skills: exo:rules'));
  });
}

const loadingSkills = fs.readdirSync('skills').filter((name) => name !== 'setup' && name !== 'rules');

for (const name of loadingSkills) {
  test(`the skill ${name} allows and runs the rules script once`, () => {
    const lines = fs.readFileSync(`skills/${name}/SKILL.md`, 'utf8').split('\n');
    const frontmatter = lines.slice(0, lines.indexOf('---', 1));
    assert.equal(frontmatter.filter((line) => line === ALLOWED_TOOLS).length, 1);
    assert.equal(lines.filter((line) => line === LOAD_LINE).length, 1);
  });
}

test('the skill setup is user-only and names the setup command', () => {
  const lines = fs.readFileSync('skills/setup/SKILL.md', 'utf8').split('\n');
  const command = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs" setup';
  assert.ok(lines.includes('disable-model-invocation: true'));
  assert.ok(lines.includes(`allowed-tools: Bash(${command})`));
  assert.ok(lines.some((line) => line.includes(`\`${command}\``)));
  assert.ok(!lines.some((line) => line.includes('!`')));
});

test('hooks.json holds only the PostToolUse event with one command', () => {
  const { hooks } = JSON.parse(fs.readFileSync('hooks/hooks.json', 'utf8'));
  assert.deepEqual(Object.keys(hooks), ['PostToolUse']);
  assert.equal(hooks.PostToolUse.flatMap((entry) => entry.hooks).length, 1);
});

test('core.md has a rule line that says when to stop', () => {
  const ruleLines = fs.readFileSync('rules/core.md', 'utf8').split('\n').filter((line) => line.startsWith('- '));
  assert.ok(ruleLines.some((line) => line.toLowerCase().includes('stop')), 'no stop line in core.md');
});
