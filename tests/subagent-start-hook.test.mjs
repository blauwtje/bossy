import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');

function subagentStartEntry() {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
  const [entry] = config.hooks.SubagentStart;
  return entry;
}

function runHook(command, pluginRoot) {
  const out = execFileSync('sh', ['-c', command], { env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot }, encoding: 'utf8' });
  return JSON.parse(out);
}

test('the SubagentStart hook matches only the exo builder, checker and researcher', () => {
  const entry = subagentStartEntry();
  const matches = (name) => new RegExp(entry.matcher).test(name);
  for (const name of ['exo:builder', 'exo:checker', 'exo:researcher']) assert.ok(matches(name), name);
  for (const name of ['builder', 'exo:other']) assert.ok(!matches(name), name);
});

test('the SubagentStart hook command uses no jq, node or python', () => {
  assert.doesNotMatch(subagentStartEntry().hooks[0].command, /jq|node|python/);
});

test('the SubagentStart hook injects the full BASE.md and CODE.md as JSON additionalContext', () => {
  const pluginRoot = tempDir('exo root ');
  for (const name of ['BASE.md', 'CODE.md']) fs.copyFileSync(path.join(root, name), path.join(pluginRoot, name));
  const parsed = runHook(subagentStartEntry().hooks[0].command, pluginRoot);
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'SubagentStart');
  const context = parsed.hookSpecificOutput.additionalContext;
  assert.ok(context.includes(fs.readFileSync(path.join(root, 'BASE.md'), 'utf8')));
  assert.ok(context.includes(fs.readFileSync(path.join(root, 'CODE.md'), 'utf8')));
  assert.ok(context.length < 10000);
});

test('the SubagentStart hook escapes quotes, backslashes, tabs, carriage returns, backticks and ${...}', () => {
  const pluginRoot = tempDir('exo root ');
  const tricky = 'say "hi" \\n C:\\path\ttab\r\nline `tick` ${HOME} $(id) \'q\'\n';
  for (const name of ['BASE.md', 'CODE.md']) fs.writeFileSync(path.join(pluginRoot, name), tricky);
  const parsed = runHook(subagentStartEntry().hooks[0].command, pluginRoot);
  const context = parsed.hookSpecificOutput.additionalContext;
  assert.ok(context.includes(tricky));
});
