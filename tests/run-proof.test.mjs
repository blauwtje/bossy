import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/run-proof.mjs');

function cleanEnv() {
  const env = { ...process.env, TMPDIR: tempDir() };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function runProof(args, cwd) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
    env: cleanEnv(),
    timeout: 30000
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, lines: result.stdout.split('\n').filter((line) => line !== '') };
}

function proofWorkspace(testBody) {
  return writeFiles(tempDir(), { 'sample.test.mjs': `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n${testBody}\n` });
}

function printing(sample) {
  return ['--', 'printf', '%s\\n', ...sample.split('\n')];
}

test('a command without words prints usage on stderr and exits 2', () => {
  const result = runProof([], tempDir());
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage: bossy run-proof/);
  assert.equal(result.stdout, '');
});

test('parallel failing runs in one scratch directory each keep their own log', async () => {
  const env = cleanEnv();
  const runs = Array.from({ length: 24 }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, '--', 'false'], { env, stdio: 'ignore' });
    child.on('close', resolve);
  }));
  await Promise.all(runs);
  const logs = fs.readdirSync(path.join(env.TMPDIR, 'bossy'), { recursive: true }).filter((name) => name.endsWith('.log'));
  assert.equal(logs.length, 24);
});

test('--timeout=1 is read like --timeout 1', () => {
  const result = runProof(['--timeout=1', '--', 'sleep', '30'], tempDir());
  assert.equal(result.status, 124);
  assert.match(result.lines[0], /^TIMEOUT 1\.\ds$/);
});

test('an unknown option names itself, prints usage and exits 2', () => {
  const result = runProof(['--timeuot', '1', '--', 'true'], tempDir());
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--timeuot/);
  assert.match(result.stderr, /usage: bossy run-proof/);
  assert.equal(result.stdout, '');
});

test('a timeout that is not a positive number names the option and exits 2', () => {
  const result = runProof(['--timeout', 'abc', '--', 'true'], tempDir());
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--timeout must be a positive number of seconds, got 'abc'/);
  assert.match(result.stderr, /usage: bossy run-proof/);
});

test('a passing node test run prints one PASS line with the test counts', () => {
  const cwd = proofWorkspace("test('a', () => {});\ntest('b', () => {});");
  const result = runProof(['--', process.execPath, '--test', 'sample.test.mjs'], cwd);
  assert.equal(result.status, 0);
  assert.equal(result.lines.length, 1);
  assert.match(result.lines[0], /^PASS \d+\.\ds tests 2, pass 2, fail 0$/);
});

test('a passing command without a known runner prints its last non-empty line', () => {
  const result = runProof(['--', 'printf', 'first\\nlast line\\n\\n'], tempDir());
  assert.deepEqual(result.lines.length, 1);
  assert.match(result.lines[0], /^PASS \d+\.\ds last line$/);
});

test('a passing command with no output says so', () => {
  const result = runProof(['--', 'true'], tempDir());
  assert.match(result.lines[0], /^PASS \d+\.\ds no output$/);
});

test('ANSI escapes are stripped from the summary', () => {
  const result = runProof(['--', 'printf', '\\033[32mgreen text\\033[0m\\n'], tempDir());
  assert.match(result.lines[0], /^PASS \d+\.\ds green text$/);
});

test('a pass leaves no log file', () => {
  const tmp = tempDir();
  spawnSync(process.execPath, [SCRIPT, '--', 'true'], { cwd: tempDir(), env: { ...cleanEnv(), TMPDIR: tmp } });
  const logs = fs.existsSync(path.join(tmp, 'bossy')) ? fs.readdirSync(path.join(tmp, 'bossy'), { recursive: true }).filter((name) => name.endsWith('.log')) : [];
  assert.deepEqual(logs, []);
});

test('a failing run mirrors the exit code, shows the failing assertion and keeps the full log', () => {
  const cwd = proofWorkspace("test('breaks', () => { assert.equal(1 + 1, 3); });");
  const result = runProof(['--', process.execPath, '--test', 'sample.test.mjs'], cwd);
  assert.equal(result.status, 1);
  assert.match(result.lines[0], /^FAIL \d+\.\ds exit 1$/);
  assert.match(result.stdout, /Expected values to be strictly equal/);
  const logLine = result.lines.at(-1);
  assert.match(logLine, /^log: .+proof-.+\.log$/);
  const log = fs.readFileSync(logLine.slice('log: '.length), 'utf8');
  assert.match(log, /Expected values to be strictly equal/);
  assert.match(log, /tests 1/);
});

test('a failing run passes through another exit code', () => {
  const result = runProof(['--', 'sh', '-c', 'echo boom failed; exit 7'], tempDir());
  assert.equal(result.status, 7);
  assert.match(result.lines[0], /^FAIL \d+\.\ds exit 7$/);
  assert.ok(result.lines.includes('boom failed'));
});

test('a failing run without a relevant line falls back to the last 20 lines', () => {
  const body = Array.from({ length: 30 }, (_, index) => `row ${index + 1}`).join('; echo ');
  const result = runProof(['--', 'sh', '-c', `echo ${body}; exit 3`], tempDir());
  assert.equal(result.status, 3);
  assert.equal(result.lines.length, 22);
  assert.equal(result.lines[1], 'row 11');
  assert.equal(result.lines[20], 'row 30');
});

test('a failing run prints the last 40 relevant lines', () => {
  const result = runProof(['--', 'sh', '-c', 'i=0; while [ $i -lt 100 ]; do echo error $i; i=$((i+1)); done; exit 1'], tempDir());
  assert.equal(result.lines.length, 42);
  assert.equal(result.lines[1], 'error 60');
  assert.equal(result.lines[40], 'error 99');
});

test('a failing run shows 2 lines of context around each relevant line', () => {
  const lines = ['setup 1', 'setup 2', 'setup 3', 'Error: boom', '    at first (a.js:1:1)', '    at second (b.js:2:2)', '    at third (c.js:3:3)', 'teardown'];
  const result = runProof(['--', 'sh', '-c', `printf '%s\\n' ${lines.map((line) => `'${line}'`).join(' ')}; exit 1`], tempDir());
  assert.equal(result.status, 1);
  assert.deepEqual(result.lines.slice(1, -1), ['setup 2', 'setup 3', 'Error: boom', '    at first (a.js:1:1)', '    at second (b.js:2:2)']);
});

test('a run printing more than the buffer cap keeps only the tail in memory and in the log', () => {
  const script = "const line = 'x'.repeat(1023) + '\\n'; for (let i = 0; i < 12288; i += 1) process.stdout.write(line); console.log('Error: last words'); process.exitCode = 1";
  const result = runProof(['--', process.execPath, '-e', script], tempDir());
  assert.equal(result.status, 1);
  assert.ok(result.lines.includes('Error: last words'));
  const log = fs.readFileSync(result.lines.at(-1).slice('log: '.length), 'utf8');
  assert.ok(log.length <= 8 * 1024 * 1024 + 200, `log has ${log.length} characters`);
  assert.match(log.split('\n')[0], /^\[run-proof kept the last \d+ of \d+ bytes\]$/);
  assert.match(log, /Error: last words\n$/);
});

test('a timeout exits 124 quickly and leaves no child running', () => {
  const cwd = tempDir();
  const marker = `proof-sleep-${process.pid}-${Date.now()}`;
  const started = Date.now();
  const result = runProof(['--timeout', '1', '--', 'sh', '-c', `sleep 30 & sleep 31 # ${marker}`], cwd);
  assert.equal(result.status, 124);
  assert.ok(Date.now() - started < 10000);
  assert.match(result.lines[0], /^TIMEOUT 1\.\ds$/);
  assert.match(result.lines.at(-1), /^log: /);
  const left = spawnSync('pgrep', ['-f', marker], { encoding: 'utf8' });
  assert.equal(left.stdout.trim(), '');
});

test('several words keep the quoting of the caller', () => {
  const result = runProof(['--', process.execPath, '-e', "require('assert').strictEqual(1, 2)"], tempDir());
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Expected values to be strictly equal/);
});

test('one word runs as a shell script', () => {
  const result = runProof(['--', 'echo a | tr a b'], tempDir());
  assert.match(result.lines[0], /^PASS \d+\.\ds b$/);
});

test('a background child holding the pipe neither delays nor fails a finished command', () => {
  const duration = 40000 + (process.pid % 10000);
  const started = Date.now();
  const result = runProof(['--timeout', '2', '--', `sleep ${duration} & echo ok`], tempDir());
  assert.equal(result.status, 0);
  assert.ok(Date.now() - started < 1500);
  assert.match(result.lines[0], /^PASS \d+\.\ds ok$/);
  assert.equal(spawnSync('pgrep', ['-f', `sleep ${duration}`], { encoding: 'utf8' }).stdout.trim(), '');
});

test('a child killed by a signal exits 128 plus the signal number', () => {
  const result = runProof(['--', 'kill -TERM $$'], tempDir());
  assert.equal(result.status, 143);
  assert.match(result.lines[0], /^FAIL \d+\.\ds exit 143$/);
});

for (const [signal, status] of [['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129]]) {
  test(`${signal} to run-proof kills the child process group and exits ${status}`, async () => {
    const cwd = tempDir();
    const ready = path.join(cwd, 'ready');
    const duration = 40000 + (process.pid % 10000);
    const proof = spawn(process.execPath, [SCRIPT, '--', `touch ${ready}; sleep ${duration} & sleep ${duration}`], { cwd, env: cleanEnv(), stdio: 'ignore' });
    const closed = new Promise((resolve) => proof.on('close', (code) => resolve(code)));
    try {
      while (!fs.existsSync(ready)) await new Promise((resolve) => setTimeout(resolve, 20));
      proof.kill(signal);
      assert.equal(await closed, status);
      assert.equal(spawnSync('pgrep', ['-f', `sleep ${duration}`], { encoding: 'utf8' }).stdout.trim(), '');
    } finally {
      spawnSync('pkill', ['-f', `sleep ${duration}`]);
    }
  });
}

const SAMPLES = [
  ['vitest', ' Test Files  1 passed (1)\n      Tests  4 passed (4)\n   Duration  1.2s', 'Tests 4 passed (4)'],
  ['jest', 'Test Suites: 1 passed, 1 total\nTests:       1 failed, 2 passed, 3 total\nTime: 1 s', 'Tests: 1 failed, 2 passed, 3 total'],
  ['playwright', 'Running 5 tests using 1 worker\n  5 passed (3.1s)', '5 passed (3.1s)'],
  ['playwright with flaky and skipped', 'Running 8 tests using 1 worker\n  2 skipped\n  1 flaky\n  5 passed (3.2s)', '5 passed, 1 flaky, 2 skipped (3.2s)'],
  ['playwright with skipped only', '  5 passed (3.2s)\n  2 skipped', '5 passed, 2 skipped (3.2s)'],
  ['go', 'ok  \texample.com/a\t0.012s\nok  \texample.com/b\t(cached)\n?   \texample.com/c\t[no test files]\nok  \texample.com/d\t1.2s', 'go: 3 ok, 1 no test files'],
  ['go without untested packages', 'ok  \texample.com/a\t0.012s', 'go: 1 ok'],
  ['cargo', 'running 3 tests\ntest result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out', 'test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out'],
  ['pytest', '=========== test session starts ===========\n============ 6 passed in 0.12s ============', '6 passed in 0.12s'],
  ['node tap', '# tests 8\n# suites 0\n# pass 7\n# fail 1', 'tests 8, pass 7, fail 1'],
  ['node spec', 'ℹ tests 8\nℹ suites 0\nℹ pass 8\nℹ fail 0', 'tests 8, pass 8, fail 0']
];

test('TAP ok lines are not summarized as go packages', () => {
  const result = runProof(printing('ok 1 first\nok 2 second'), tempDir());
  assert.equal(result.status, 0);
  assert.match(result.lines[0], /^PASS \d+\.\ds ok 2 second$/);
});

for (const [runner, sample, summary] of SAMPLES) {
  test(`the ${runner} summary is parsed from the output`, () => {
    const result = runProof(printing(sample), tempDir());
    assert.equal(result.status, 0);
    assert.match(result.lines[0], new RegExp(`^PASS \\d+\\.\\ds ${summary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
}

test('a signal that arrives as the child starts still exits 128 plus the signal number', () => {
  const cwd = writeFiles(tempDir(), {
    'interrupt.cjs': [
      "const childProcess = require('node:child_process');",
      "const { syncBuiltinESMExports } = require('node:module');",
      'const { spawn } = childProcess;',
      'childProcess.spawn = (...args) => {',
      '  const child = spawn(...args);',
      "  process.kill(process.pid, 'SIGINT');",
      '  return child;',
      '};',
      'syncBuiltinESMExports();'
    ].join('\n')
  });
  const result = spawnSync(process.execPath, ['--require', path.join(cwd, 'interrupt.cjs'), SCRIPT, '--', 'sleep 5'], { cwd, env: cleanEnv(), timeout: 30000 });
  assert.equal(result.signal, null);
  assert.equal(result.status, 130);
});
