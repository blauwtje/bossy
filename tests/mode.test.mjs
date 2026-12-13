import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

function run(home, ...args) {
  return spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/mode.mjs'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude') }
  });
}

const modeFile = (home) => path.join(home, '.claude/bossy/mode');

test('a missing mode file means lite, the mode after install', () => {
  const home = tempDir('mode-default-');
  const result = run(home);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'lite\n');
  assert.ok(!fs.existsSync(modeFile(home)));
});

test('a mode argument is written and printed', () => {
  const home = tempDir('mode-write-');
  for (const mode of ['full', 'lite', 'off']) {
    assert.equal(run(home, mode).stdout, `${mode}\n`);
    assert.equal(fs.readFileSync(modeFile(home), 'utf8').trim(), mode);
    assert.equal(run(home).stdout, `${mode}\n`);
  }
});

test('an unknown mode fails and keeps the stored one', () => {
  const home = tempDir('mode-unknown-');
  run(home, 'lite');
  const result = run(home, 'loud');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /off, lite, full/);
  assert.equal(run(home).stdout, 'lite\n');
});

test('a marked session is full, any other follows the global mode', async () => {
  const home = tempDir('mode-session-');
  run(home, 'lite');
  fs.mkdirSync(path.join(home, '.claude/bossy/sessions'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude/bossy/sessions/marked'), '');
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const { modeFor } = await import('../scripts/lib/mode.mjs');
  assert.equal(modeFor('marked'), 'full');
  assert.equal(modeFor('other'), 'lite');
  assert.equal(modeFor(undefined), 'lite');
});

test('a session id outside letters, digits, _ and - is never marked or read', async () => {
  const home = tempDir('mode-session-id-');
  run(home, 'lite');
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const { markSession, modeFor } = await import('../scripts/lib/mode.mjs');
  assert.equal(modeFor('../mode'), 'lite');
  for (const id of ['..', 'a/b', '', 'a b']) assert.throws(() => markSession(id), /session id/);
  assert.ok(!fs.existsSync(path.join(home, '.claude/bossy/sessions')));
  markSession('ok_id-1');
  assert.equal(modeFor('ok_id-1'), 'full');
});

test('BOSSY_HOME moves the mode and session markers, read on every call', async () => {
  const home = tempDir('mode-user-home-');
  const bossyHome = tempDir('mode-bossy-home-');
  run(home, 'full');
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const { markSession, modeFor, setMode } = await import('../scripts/lib/mode.mjs');
  assert.equal(modeFor('moved'), 'full');
  process.env.BOSSY_HOME = bossyHome;
  try {
    assert.equal(modeFor('moved'), 'lite');
    setMode('lite');
    markSession('moved');
    assert.equal(fs.readFileSync(modeFile(bossyHome), 'utf8'), 'lite\n');
    assert.ok(fs.existsSync(path.join(bossyHome, '.claude/bossy/sessions/moved')));
    assert.equal(modeFor('moved'), 'full');
    assert.equal(run(home).stdout, 'lite\n');
  } finally {
    delete process.env.BOSSY_HOME;
  }
  assert.equal(modeFor('moved'), 'full');
  assert.equal(fs.readFileSync(modeFile(home), 'utf8'), 'full\n');
  assert.ok(!fs.existsSync(path.join(home, '.claude/bossy/sessions')));
});

test('line on or off is written, printed and leaves the mode alone', () => {
  const home = tempDir('mode-line-');
  run(home, 'lite');
  assert.equal(run(home, 'line').stdout, 'line on\n');
  assert.equal(run(home, 'line', 'off').stdout, 'line off\n');
  assert.equal(run(home, 'line').stdout, 'line off\n');
  assert.match(run(home, 'line', 'on').stdout, /^line on\nstatus line set in /);
  assert.equal(run(home, 'line').stdout, 'line on\n');
  assert.equal(run(home).stdout, 'lite\n');
});

test('a missing or unknown line file means on', async () => {
  const home = tempDir('mode-line-default-');
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const { lineState } = await import('../scripts/lib/mode.mjs');
  assert.equal(lineState(), 'on');
  fs.mkdirSync(path.join(home, '.claude/bossy'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude/bossy/line'), 'maybe\n');
  assert.equal(lineState(), 'on');
});

test('an unknown line value fails and keeps the stored one', () => {
  const home = tempDir('mode-line-unknown-');
  run(home, 'line', 'off');
  const result = run(home, 'line', 'maybe');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /use on, off/);
  assert.equal(run(home, 'line').stdout, 'line off\n');
});

test('the bossy skill passes its arguments to the mode script and allows that command', () => {
  const skill = fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills/bossy/SKILL.md'), 'utf8');
  assert.match(skill, /^disable-model-invocation: true$/m);
  assert.match(skill, /^!`node "\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\/scripts\/mode\.mjs" \$ARGUMENTS`$/m);
  assert.match(skill, /^allowed-tools: Bash\(node "\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\/scripts\/mode\.mjs" \*\)$/m);
});
