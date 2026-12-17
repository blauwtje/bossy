import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';

const BIN = path.join(REPOSITORY_ROOT, 'bin/bossy');
const bossy = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

test('bossy runs the script of its first word with the other words and passes the exit code on', () => {
  const run = bossy('run-proof', '--', 'node', '-e', 'console.log("hi"); process.exit(3)');
  assert.equal(run.status, 3);
  assert.match(run.stdout, /hi/);
});

test('bossy without a known command prints the usage and exits 2', () => {
  for (const args of [[], ['nope']]) {
    const run = bossy(...args);
    assert.equal(run.status, 2);
    assert.match(run.stderr, /^usage: bossy <diff-scope\|gain\|mode\|orchestrate-prompt\|route\|route-memory\|rules\|run-proof>/);
  }
});

test('every bossy command has a script and the file is executable', () => {
  const commands = fs.readFileSync(BIN, 'utf8').match(/COMMANDS = \[(.+?)\]/)[1].match(/[a-z-]+/g);
  for (const command of commands) assert.ok(fs.existsSync(path.join(REPOSITORY_ROOT, 'scripts', command + '.mjs')), command);
  assert.ok(fs.statSync(BIN).mode & 0o111);
});

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until(condition) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (condition()) return true;
    await wait(50);
  }
  return false;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  test(`${signal} on bossy stops the command that its script started`, async () => {
    const pidFile = path.join(tempDir('bossy-bin-'), 'pid');
    const code = 'require("node:fs").writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)';
    const wrapper = spawn(process.execPath, [BIN, 'run-proof', '--', 'node', '-e', code, pidFile], { stdio: 'ignore' });
    const closed = once(wrapper, 'close');
    assert.ok(await until(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf8') !== ''), 'the command never started');
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    wrapper.kill(signal);
    const [status] = await closed;
    const isStopped = await until(() => !isRunning(pid));
    if (!isStopped) process.kill(pid, 'SIGKILL');
    assert.ok(isStopped, `the command still runs after ${signal}`);
    assert.notEqual(status, 0);
  });
}

const skillNames = fs.readdirSync(path.join(REPOSITORY_ROOT, 'skills'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const markdownOf = (folder) => fs.readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.md')).map((name) => fs.readFileSync(path.join(folder, name), 'utf8')).join('\n');

function assertAllowsEachCommand(skill, text) {
  const allowed = fs.readFileSync(path.join(REPOSITORY_ROOT, 'skills', skill, 'SKILL.md'), 'utf8').match(/^allowed-tools: (.+)$/m)[1];
  const commands = new Set([...text.matchAll(/`bossy ([a-z-]+)/g)].map((match) => match[1]));
  assert.ok(commands.size > 0);
  for (const command of commands) assert.ok(allowed.includes(`Bash(bossy ${command} *)`), `${command} is missing from allowed-tools`);
}

for (const name of skillNames) {
  test(`the ${name} skill allows each bossy command its text runs`, () => {
    assertAllowsEachCommand(name, markdownOf(path.join(REPOSITORY_ROOT, 'skills', name)));
  });
}

test('the orchestrate skill allows each bossy command the orchestrator prompt runs', () => {
  assertAllowsEachCommand('orchestrate', fs.readFileSync(path.join(REPOSITORY_ROOT, 'agents/orchestrator.md'), 'utf8'));
});

test('bossy exits with 128 plus the signal number when a signal kills its script', () => {
  const killScript = "data:text/javascript,if(process.argv[1].endsWith('mode.mjs'))process.kill(process.pid,'SIGKILL')";
  const run = spawnSync(process.execPath, [BIN, 'mode'], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: `--import=${killScript}` } });
  assert.equal(run.status, 137);
});
