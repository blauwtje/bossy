import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const BOSSY_LINE = '[BOSSY] $0.00 · last turn $0.00';

function setup(settings) {
  const config = tempDir('statusline-setup-');
  const file = path.join(config, 'settings.json');
  if (settings !== undefined) fs.writeFileSync(file, typeof settings === 'string' ? settings : JSON.stringify(settings));
  return { config, file };
}

function run(config, ...args) {
  return spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/mode.mjs'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: config, BOSSY_HOME: config }
  });
}

function runStatusLine(config, script) {
  fs.mkdirSync(path.join(config, 'plugins'), { recursive: true });
  fs.mkdirSync(path.join(config, '.claude', 'bossy'), { recursive: true });
  fs.writeFileSync(path.join(config, '.claude', 'bossy', 'mode'), 'full\n');
  const installs = [
    { scope: 'project', installPath: path.join(config, 'missing') },
    { scope: 'user', installPath: REPOSITORY_ROOT }
  ];
  fs.writeFileSync(path.join(config, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'bossy@blauwtje': installs } }));
  const result = spawnSync('/bin/sh', ['-c', script], {
    cwd: config,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: config, BOSSY_HOME: config, NO_COLOR: '1' },
    input: JSON.stringify({ session_id: 'abc', transcript_path: path.join(config, 'abc.jsonl') })
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function bossyCommand() {
  const { config, file } = setup();
  run(config, 'line', 'on');
  return read(file).statusLine.command;
}

const BOSSY_COMMAND = bossyCommand();

test('a missing settings file is created with only the status line, and the command runs the user-scope install', () => {
  const { config, file } = setup();
  const result = run(config, 'line', 'on');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `line on\nstatus line set in ${file}\n`);
  assert.match(BOSSY_COMMAND, /bossy@blauwtje/);
  assert.deepEqual(read(file), { statusLine: { type: 'command', command: BOSSY_COMMAND } });
  assert.ok(fs.readFileSync(file, 'utf8').endsWith('}\n'));
  assert.equal(runStatusLine(config, read(file).statusLine.command), BOSSY_LINE + '\n');
});

test('settings without a status line keep their fields and get a backup', () => {
  const { config, file } = setup({ theme: 'dark' });
  run(config, 'line', 'on');

  assert.deepEqual(read(file), { theme: 'dark', statusLine: { type: 'command', command: BOSSY_COMMAND } });
  assert.deepEqual(read(file + '.bossy.bak'), { theme: 'dark' });
});

test('an existing status line keeps its fields and prints its own output above bossy', () => {
  const own = `sed -n 's/.*"session_id":"\\([^"]*\\)".*/\\1/p'`;
  const { config, file } = setup({ statusLine: { type: 'command', command: own, padding: 2 } });
  const result = run(config, 'line', 'on');

  assert.equal(result.stdout, `line on\nbossy added below your status line in ${file}\n`);
  const { statusLine } = read(file);
  assert.equal(statusLine.padding, 2);
  assert.equal(
    statusLine.command,
    `input=$(cat)\nown=$(printf '%s' "$input" | {\n${own}\n})\n[ -n "$own" ] && printf '%s\\n' "$own"\nprintf '%s' "$input" | ${BOSSY_COMMAND}`
  );
  assert.deepEqual(runStatusLine(config, statusLine.command).split('\n'), ['abc', BOSSY_LINE, '']);
});

test('own output with or without a final newline, or none, gives one line each', () => {
  for (const [own, lines] of [['echo own', ['own', BOSSY_LINE, '']], ['true', [BOSSY_LINE, '']]]) {
    const { config, file } = setup({ statusLine: { type: 'command', command: own } });
    run(config, 'line', 'on');
    assert.deepEqual(runStatusLine(config, read(file).statusLine.command).split('\n'), lines);
  }
});

test('a status line that already runs bossy is left alone', () => {
  const original = JSON.stringify({ statusLine: { type: 'command', command: BOSSY_COMMAND } });
  const { config, file } = setup(original);
  const result = run(config, 'line', 'on');

  assert.equal(result.stdout, 'line on\n');
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.ok(!fs.existsSync(file + '.bossy.bak'));
});

test('the backup of the first write is not overwritten by a later one', () => {
  const { config, file } = setup({ statusLine: { type: 'command', command: 'echo a' } });
  fs.writeFileSync(file + '.bossy.bak', 'keep');
  run(config, 'line', 'on');

  assert.equal(fs.readFileSync(file + '.bossy.bak', 'utf8'), 'keep');
});

test('invalid or non-object settings fail naming the path and stay untouched', () => {
  for (const text of ['{nope', '[1]', 'null']) {
    const { config, file } = setup(text);
    const result = run(config, 'line', 'on');

    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(file), result.stderr);
    assert.match(result.stderr, /^status line not set: .*run \/bossy line on again\n$/);
    assert.equal(fs.readFileSync(file, 'utf8'), text);
    assert.ok(!fs.existsSync(file + '.bossy.bak'));
  }
});

test('a status line with no command gets the bossy command', () => {
  const { config, file } = setup({ statusLine: { type: 'command' } });
  run(config, 'line', 'on');

  assert.deepEqual(read(file).statusLine, { type: 'command', command: BOSSY_COMMAND });
});

test('line off and bare line never touch settings', () => {
  const { config, file } = setup();
  run(config, 'line', 'off');
  run(config, 'line');

  assert.ok(!fs.existsSync(file));
});
