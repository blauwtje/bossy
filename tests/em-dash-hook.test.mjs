import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dash = String.fromCharCode(0x2014);
const config = JSON.parse(fs.readFileSync(path.join(root, 'hooks', 'hooks.json'), 'utf8'));
const [entry] = config.hooks.PostToolUse;

function run(toolInput, toolName = 'Edit', indent = 0) {
  const input = JSON.stringify({ session_id: 's', hook_event_name: 'PostToolUse', tool_name: toolName, tool_input: toolInput, tool_response: { filePath: toolInput.file_path } }, null, indent);
  return spawnSync('sh', ['-c', entry.hooks[0].command], { input, env: { ...process.env, CLAUDE_PLUGIN_ROOT: root }, encoding: 'utf8' });
}

function fixture(name, content) {
  const file = path.join(tempDir('em dash '), name);
  fs.writeFileSync(file, content);
  return file;
}

test('the hook is a PostToolUse entry on Edit|Write and there is no PreToolUse entry', () => {
  assert.equal(entry.matcher, 'Edit|Write');
  assert.equal(config.hooks.PreToolUse, undefined);
  assert.doesNotMatch(entry.hooks[0].command, /jq|node|python/);
});

for (const name of ['notes.md', 'code.py']) {
  test(`exit 2 names every em-dash line of ${name}, old ones included`, () => {
    const file = fixture(name, `one\ntwo ${dash} second\nthree\nfour\nfive ${dash} fifth\n`);
    const result = run({ file_path: file, old_string: 'x', new_string: 'y' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, new RegExp(`2:two ${dash} second`));
    assert.match(result.stderr, new RegExp(`5:five ${dash} fifth`));
    assert.doesNotMatch(result.stderr, /one|three|four/);
  });
}

test('a clean file exits 0 with no output', () => {
  const result = run({ file_path: fixture('clean.md', 'a\nb\n') });
  assert.equal(result.status, 0);
  assert.equal(result.stdout + result.stderr, '');
});

test('a binary file holding the em-dash bytes and a NUL exits 0', () => {
  const file = fixture('blob.bin', Buffer.concat([Buffer.from(`a${dash}b`), Buffer.from([0, 1, 2])]));
  assert.equal(run({ file_path: file }).status, 0);
});

test('a missing file exits 0', () => {
  assert.equal(run({ file_path: path.join(tempDir('em dash '), 'gone.md') }).status, 0);
});

test('a Write whose content mentions another file_path reads the real one', () => {
  const file = fixture('written.md', `x ${dash} y\n`);
  const content = 'text "file_path":"/elsewhere" and "tool_input":{"file_path":"/elsewhere"}';
  const result = run({ file_path: file, content }, 'Write');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /1:x /);
  const clean = fixture('clean2.md', 'ok\n');
  assert.equal(run({ file_path: clean, content: `"file_path":"${file}"` }, 'Write').status, 0);
});

test('file_path is found after other keys and in indented JSON', () => {
  const file = fixture('order.md', `x ${dash} y\n`);
  assert.equal(run({ old_string: 'a', new_string: 'b', file_path: file }).status, 2);
  assert.equal(run({ file_path: file, content: 'c' }, 'Write', 2).status, 2);
});
