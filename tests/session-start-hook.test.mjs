import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

test('the SessionStart hook prints the root path, BASE.md and CODE.md', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
  const [entry] = config.hooks.SessionStart;
  assert.equal(entry.matcher, 'startup|clear|compact');
  const pluginRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'exo root '));
  for (const name of ['BASE.md', 'CODE.md']) fs.copyFileSync(path.join(root, name), path.join(pluginRoot, name));
  const out = execFileSync('sh', ['-c', entry.hooks[0].command], { env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot }, encoding: 'utf8' });
  assert.ok(out.includes(pluginRoot));
  assert.ok(out.includes(fs.readFileSync(path.join(root, 'BASE.md'), 'utf8')));
  assert.ok(out.includes(fs.readFileSync(path.join(root, 'CODE.md'), 'utf8')));
  assert.ok(out.length < 12000);
});
