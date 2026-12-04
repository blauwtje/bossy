import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');

function runSessionStart(cue, PATH = process.env.PATH) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
  const [entry] = config.hooks.SessionStart;
  assert.equal(entry.matcher, 'startup|clear|compact');
  const pluginRoot = tempDir('exo root ');
  fs.cpSync(path.join(root, 'rules'), path.join(pluginRoot, 'rules'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'scripts'));
  fs.copyFileSync(path.join(root, 'scripts', 'rules-cue.mjs'), path.join(pluginRoot, 'scripts', 'rules-cue.mjs'));
  for (const name of ['BASE.md', 'CODE.md']) fs.copyFileSync(path.join(root, name), path.join(pluginRoot, name));
  const env = { ...process.env, PATH, CLAUDE_PLUGIN_ROOT: pluginRoot, TMPDIR: tempDir('exo tmp ') };
  delete env.EXO_RULES_ON_CUE;
  if (cue !== undefined) env.EXO_RULES_ON_CUE = cue;
  const out = execFileSync('sh', ['-c', entry.hooks[0].command], {
    env,
    input: JSON.stringify({ session_id: 's-start', source: 'startup' }),
    encoding: 'utf8'
  });
  return { pluginRoot, out };
}

function read(name) {
  return fs.readFileSync(path.join(root, name), 'utf8');
}

test('with EXO_RULES_ON_CUE=0 the SessionStart hook prints the root path, then BASE.md and CODE.md in full', () => {
  const { pluginRoot, out } = runSessionStart('0');
  assert.equal(out, `exo rules, from ${pluginRoot}/BASE.md:\n${read('BASE.md')}exo code rules, from ${pluginRoot}/CODE.md:\n${read('CODE.md')}`);
});

test('with EXO_RULES_ON_CUE=0 the SessionStart hook runs without node on PATH, so it starts no node process', () => {
  const { pluginRoot, out } = runSessionStart('0', '/usr/bin:/bin');
  assert.equal(out, `exo rules, from ${pluginRoot}/BASE.md:\n${read('BASE.md')}exo code rules, from ${pluginRoot}/CODE.md:\n${read('CODE.md')}`);
});

test('by default the SessionStart hook prints the root path and the core rules, not the full BASE.md', () => {
  const { pluginRoot, out } = runSessionStart(undefined);
  assert.ok(out.includes(`${pluginRoot}/rules/core.md`));
  assert.ok(out.includes(read('rules/core.md')));
  assert.ok(!out.includes(read('BASE.md')));
  assert.ok(Buffer.byteLength(out) < 1500);
});
