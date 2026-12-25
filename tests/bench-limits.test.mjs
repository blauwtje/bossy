import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';
import { FIXTURES, project, bench, pause, run } from './bench-harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/bench.mjs');

test('an eval that runs past --max-minutes is killed, and the message names the limit and the output dir', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--max-minutes', '0.02'], undefined, 0, { FAKE_SLEEP_MS: '20000' });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /--max-minutes 0\.02/);
  assert.match(result.stderr, /evals-cost\/results\/\d{8}T\d{6}Z-claude-opus-5-5-high/);
  assert.equal(fs.existsSync(setup.made), false);
});

test('the --max-minutes kill also stops the processes the eval started', async () => {
  const setup = project();
  const marker = path.join(setup.root, 'grandchild-wrote');
  const result = bench(setup, ['--yes', '--max-minutes', '0.02'], undefined, 0, { FAKE_SLEEP_MS: '20000', FAKE_MARKER: marker });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  await pause(3500);
  assert.equal(fs.existsSync(marker), false);
});

test('SIGTERM to the bench stops the eval and the processes it started, and exits non-zero', async () => {
  const setup = project();
  const marker = path.join(setup.root, 'grandchild-wrote');
  const child = spawn(process.execPath, [SCRIPT, '--yes'], {
    cwd: setup.root,
    stdio: 'ignore',
    env: { ...process.env, PATH: `${setup.bin}${path.delimiter}${process.env.PATH}`, FAKE_LOG: setup.log, FAKE_MADE: setup.made, FAKE_FIXTURES: FIXTURES, FAKE_AGGREGATE: path.join(FIXTURES, 'aggregate-result.json'), FAKE_STATUS: '0', FAKE_SLEEP_MS: '20000', FAKE_MARKER: marker }
  });
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));
  while (!fs.existsSync(setup.log)) await pause(50);
  child.kill('SIGTERM');
  const { code } = await exited;
  assert.notEqual(code, 0);
  assert.notEqual(code, null);
  await pause(3500);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.existsSync(setup.made), false);
});

test('--skill-effort leaves CLAUDE_CODE_EFFORT_LEVEL unset for the bossy arm and is refused for an arm with bare runs', () => {
  const setup = project();
  const plan = bench(setup, ['--arm', 'bossy', '--skill-effort', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Start: claude-opus-5-5 skill in the bossy arm only/);
  assert.match(plan.stdout, /^Command: claude plugin eval /m);
  const inherited = process.env.CLAUDE_CODE_EFFORT_LEVEL;
  process.env.CLAUDE_CODE_EFFORT_LEVEL = 'max';
  try {
    bench(setup, ['--arm', 'bossy', '--skill-effort', '--yes', '--runs', '1']);
  } finally {
    if (inherited === undefined) delete process.env.CLAUDE_CODE_EFFORT_LEVEL;
    else process.env.CLAUDE_CODE_EFFORT_LEVEL = inherited;
  }
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  assert.equal(call.effort, undefined);
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  assert.match(path.basename(output), /-claude-opus-5-5-skill$/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8')).meta.effort, 'skill');
  assert.equal(bench(setup, ['--skill-effort', '--dry-run']).status, 2);
  assert.equal(bench(setup, ['--arm', 'bare', '--skill-effort', '--dry-run']).status, 2);
});

test('--arm bossy --skill-effort --keep-traces stores each bossy run\'s hand-off and reports it in a Hand-off column', () => {
  const setup = project();
  const traces = tempDir('traces-');
  fs.copyFileSync(path.join(FIXTURES, 'direct-piped.jsonl'), path.join(traces, 'bossy.jsonl'));
  const result = bench(setup, ['--arm', 'bossy', '--case', 'small-rename*', '--runs', '1', '--skill-effort', '--keep-traces', '--yes'], undefined, 0, { FAKE_FIXTURES: traces });
  const output = JSON.parse(fs.readFileSync(setup.log, 'utf8')).args;
  const usagePath = path.join(output[output.indexOf('--output-dir') + 1], 'usage.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(usagePath, 'utf8')).runs.filter((entry) => entry.arm === 'bossy').map((entry) => entry.handOff), ['2 fails -> opus']);
  assert.match(result.stdout, /^Case\s+Hand-off$/m);
  assert.match(result.stdout, /^small-rename\s+2 fails -> opus$/m);
});
