import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');

function hookCommand(event) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
  const [entry] = config.hooks[event];
  return { matcher: entry.matcher, command: entry.hooks[0].command };
}

function setup(cue) {
  const pluginRoot = tempDir('exo root ');
  for (const name of ['BASE.md', 'CODE.md']) fs.copyFileSync(path.join(root, name), path.join(pluginRoot, name));
  fs.cpSync(path.join(root, 'rules'), path.join(pluginRoot, 'rules'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'scripts'));
  fs.copyFileSync(path.join(root, 'scripts', 'rules-cue.mjs'), path.join(pluginRoot, 'scripts', 'rules-cue.mjs'));
  fs.mkdirSync(path.join(pluginRoot, 'skills'));
  for (const entry of fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true })) {
    if (entry.isDirectory()) fs.mkdirSync(path.join(pluginRoot, 'skills', entry.name));
  }
  return { pluginRoot, tmp: tempDir('exo tmp '), cue };
}

function hookEnv(env) {
  const vars = { ...process.env, CLAUDE_PLUGIN_ROOT: env.pluginRoot, TMPDIR: env.tmp };
  delete vars.EXO_RULES_ON_CUE;
  if (env.cue !== undefined) vars.EXO_RULES_ON_CUE = env.cue;
  return vars;
}

function run(env, event, payload) {
  const { command } = hookCommand(event);
  return execFileSync('sh', ['-c', command], {
    input: JSON.stringify(payload),
    env: hookEnv(env),
    encoding: 'utf8'
  });
}

function skillCall(env, sessionId, skill, agent = {}) {
  return run(env, 'PreToolUse', { session_id: sessionId, ...agent, tool_name: 'Skill', tool_input: { skill } });
}

function promptCall(env, sessionId, prompt) {
  return run(env, 'UserPromptSubmit', { session_id: sessionId, prompt });
}

function sessionStart(env, sessionId, source) {
  return run(env, 'SessionStart', { session_id: sessionId, source });
}

function read(name) {
  return fs.readFileSync(path.join(root, name), 'utf8');
}

test('the PreToolUse hook matches only the Skill tool', () => {
  assert.equal(hookCommand('PreToolUse').matcher, 'Skill');
});

test('every rules hook runs scripts/rules-cue.mjs', () => {
  for (const event of ['SessionStart', 'UserPromptSubmit', 'PreToolUse']) {
    assert.ok(hookCommand(event).command.includes('scripts/rules-cue.mjs'), event);
  }
});

test('with EXO_RULES_ON_CUE=0 SessionStart prints BASE.md and CODE.md in full, as before the cue', () => {
  const env = setup('0');
  const out = sessionStart(env, 's-start', 'startup');
  assert.equal(out, `exo rules, from ${env.pluginRoot}/BASE.md:\n${read('BASE.md')}exo code rules, from ${env.pluginRoot}/CODE.md:\n${read('CODE.md')}`);
});

test('with EXO_RULES_ON_CUE=0 an exo skill call and an /exo: prompt print nothing', () => {
  const env = setup('0');
  assert.equal(skillCall(env, 's-skill', 'exo:spec'), '');
  assert.equal(promptCall(env, 's-prompt', '/exo:build x'), '');
});

test('by default SessionStart prints only the core rules, not BASE.md', () => {
  const env = setup();
  const out = sessionStart(env, 's-start', 'startup');
  assert.ok(out.includes(`exo rules, from ${env.pluginRoot}/rules/core.md:`));
  assert.ok(out.includes(read('rules/core.md')));
  assert.ok(!out.includes(read('BASE.md')));
  assert.ok(Buffer.byteLength(out) < 1500);
});

test('by default an exo skill call injects BASE.md and CODE.md in full, once per session', () => {
  const env = setup();
  const parsed = JSON.parse(skillCall(env, 's-skill', 'exo:spec'));
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'PreToolUse');
  const context = parsed.hookSpecificOutput.additionalContext;
  assert.ok(context.includes(read('BASE.md')));
  assert.ok(context.includes(read('CODE.md')));
  assert.equal(skillCall(env, 's-skill', 'exo:build'), '');
});

test('by default an exo skill call inside a subagent leaves the marker, so the parent still loads the rules', () => {
  const env = setup();
  const subagent = { agent_id: 'a8a889487260aac23', agent_type: 'general-purpose' };
  assert.equal(skillCall(env, 's-agent', 'exo:watch', subagent), '');
  assert.ok(JSON.parse(skillCall(env, 's-agent', 'exo:diagnose')).hookSpecificOutput.additionalContext.includes(read('BASE.md')));
});

test('by default a bare skill name that matches a folder under skills/ loads nothing', () => {
  const env = setup();
  assert.equal(skillCall(env, 's-bare', 'build'), '');
});

test('by default an unreadable rules file writes no marker, so the next exo skill call loads the rules', () => {
  const env = setup();
  const baseFile = path.join(env.pluginRoot, 'BASE.md');
  const base = fs.readFileSync(baseFile);
  fs.rmSync(baseFile);
  assert.throws(() => skillCall(env, 's-retry', 'exo:spec'));
  fs.writeFileSync(baseFile, base);
  assert.ok(JSON.parse(skillCall(env, 's-retry', 'exo:spec')).hookSpecificOutput.additionalContext.includes(read('BASE.md')));
});

test('by default a skill that is not exo prints nothing', () => {
  const env = setup();
  assert.equal(skillCall(env, 's-other', 'other:thing'), '');
});

test('by default an /exo: prompt loads the rules in a new session and a plain prompt prints nothing', () => {
  const env = setup();
  const parsed = JSON.parse(promptCall(env, 's-prompt', '/exo:build x'));
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.ok(parsed.hookSpecificOutput.additionalContext.includes(read('BASE.md')));
  assert.equal(promptCall(env, 's-plain', 'fix the typo'), '');
});

test('by default a compact SessionStart clears the marker so the next exo skill call loads the rules again', () => {
  const env = setup();
  assert.ok(skillCall(env, 's-compact', 'exo:spec').length > 0);
  assert.equal(skillCall(env, 's-compact', 'exo:spec'), '');
  sessionStart(env, 's-compact', 'compact');
  assert.ok(JSON.parse(skillCall(env, 's-compact', 'exo:spec')).hookSpecificOutput.additionalContext.includes(read('BASE.md')));
});

test('by default a session_id with path characters prints nothing and writes no marker', () => {
  const env = setup();
  assert.equal(skillCall(env, '../x', 'exo:spec'), '');
  assert.ok(!fs.existsSync(path.join(env.tmp, 'exo', 'x')));
});

test('core.md has at most 6 rule lines and one of them says when to stop', () => {
  const ruleLines = read('rules/core.md').split('\n').filter((line) => line.startsWith('- '));
  assert.ok(ruleLines.length <= 6, `core.md has ${ruleLines.length} rule lines`);
  assert.ok(ruleLines.some((line) => line.toLowerCase().includes('stop')), 'no stop line in core.md');
});
