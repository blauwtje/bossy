import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { tempDir, writeFiles } from './harness.mjs';
import { project, bench, pause, run, usage, times, delegatePrompt, interleavedProject, calls, armOf, interleavedUsage } from './bench-harness.mjs';

test('every eval finds the bossy command, which claude plugin eval leaves off the PATH', () => {
  for (const [setup, args] of [[project(), ['--arm', 'bossy']], [interleavedProject(), ['--arm', 'interleaved', '--case', 'fastapi-a']]]) {
    const claudeDir = tempDir('claude-bin-');
    fs.cpSync(setup.bin, claudeDir, { recursive: true });
    bench(setup, ['--yes', '--runs', '1', ...args], undefined, 0, { FAKE_INTERLEAVED: '1', PATH: `${claudeDir}${path.delimiter}${process.env.PATH}` });
    for (const call of calls(setup)) assert.equal(call.pathFirst, path.join(call.cwd, 'bin'), args.join(' '));
  }
});

test('--arm interleaved --dry-run plans the delegate cases in three arms, with the unseen-case assumption, and runs nothing', () => {
  const setup = interleavedProject();
  const plan = bench(setup, ['--arm', 'interleaved', '--runs', '2', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /^Start: claude-opus-5-5, bare, control and bossy at high; /m);
  assert.match(plan.stdout, /^Cases tagged delegate in evals-cost: fastapi-a, fastapi-b, fastapi-c$/m);
  assert.match(plan.stdout, /3 tasks x 3 arms x 2 runs = 18 runs: 6 bare, 6 control, 6 bossy/);
  assert.match(plan.stdout, /Delegate file searches to a Haiku subagent\./);
  assert.match(plan.stdout, /^Assumption: fastapi-b has no priced runs, so it is estimated at the highest per-run cost in \S+20260102T000000Z-opus\.json, \$0\.5000 \(small-rename-orchestrate\), times its scaffold lines over that case's, 20\/20: \$0\.5000 per run$/m);
  assert.match(plan.stdout, /^Assumption: fastapi-c .* 30\/20: \$0\.7500 per run$/m);
  assert.match(plan.stdout, /estimated \$9\.30 at list prices/);
  assert.doesNotMatch(plan.stdout, /drop to 2 tasks/);
  assert.equal(fs.existsSync(setup.log), false);
  const over = bench(setup, ['--arm', 'interleaved', '--runs', '3', '--dry-run']);
  assert.match(over.stdout, /estimated \$13\.95 at list prices/);
  assert.match(over.stdout, /--case fastapi-a,fastapi-b to drop to 2 tasks/);
  const two = bench(setup, ['--arm', 'interleaved', '--runs', '3', '--case', 'fastapi-a,fastapi-b', '--dry-run']);
  assert.match(two.stdout, /2 tasks x 3 arms x 3 runs = 18 runs/);
});

test('--arm interleaved --yes starts the three arms of each case and run together, rotating the order, with their own targets and BOSSY_HOME', () => {
  const setup = interleavedProject();
  const home = tempDir('home-');
  writeFiles(home, { '.claude/bossy/mode': 'full\n' });
  const result = bench(setup, ['--yes', '--arm', 'interleaved', '--runs', '2', '--case', 'fastapi-a,fastapi-b'], undefined, 0, { HOME: home, FAKE_INTERLEAVED: '1', FAKE_SLEEP_MS: '400', FAKE_COSTS: JSON.stringify({ bare: 0.5, control: 0.45, bossy: 0.4 }) });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.readFileSync(path.join(home, '.claude/bossy/mode'), 'utf8'), 'full\n');
  const made = calls(setup);
  assert.equal(made.length, 12);
  const triples = [0, 3, 6, 9].map((start) => made.slice().sort((a, b) => a.started - b.started).slice(start, start + 3));
  for (const triple of triples) {
    assert.deepEqual(triple.map(armOf).sort(), ['bare', 'bossy', 'control']);
    assert.ok(Math.max(...triple.map((call) => call.started)) < Math.min(...triple.map((call) => call.finished)), 'the three arms run at once');
    assert.equal(new Set(triple.map((call) => call.args[call.args.indexOf('--case') + 1].replace(/-orchestrate$/, ''))).size, 1);
  }
  assert.match(result.stdout, /^run 1 fastapi-a: bare, control, bossy$/m);
  assert.match(result.stdout, /^run 1 fastapi-b: control, bossy, bare$/m);
  assert.match(result.stdout, /^run 2 fastapi-a: bare, control, bossy$/m);
  assert.equal(new Set(made.map((call) => call.bossyHome)).size, 1);
  for (const call of made) {
    assert.equal(call.homeMode, 'off\n');
    assert.ok(!path.resolve(call.bossyHome).startsWith(path.resolve(home)));
    const flags = call.args.join(' ');
    assert.match(flags, / --runs 1 /);
    if (armOf(call) === 'bossy') {
      assert.equal(call.args[2], '.');
      assert.match(flags, /--eval-dir evals-cost .*--ablation none .*--case fastapi-[ab]-orchestrate$/);
      assert.equal(call.effort, 'high');
      continue;
    }
    assert.notEqual(call.args[2], '.');
    assert.doesNotMatch(flags, /--ablation/);
    assert.match(flags, /--case fastapi-[ab]$/);
    assert.equal(call.effort, 'high');
    assert.equal(call.hasRepos, true);
    assert.equal(call.reposLinked, false, 'claude plugin eval refuses a symlinked directory under the eval dir');
    const bare = delegatePrompt('cost, bare, delegate');
    if (armOf(call) === 'bare') assert.equal(call.prompt, bare);
    else assert.equal(call.prompt, `${bare.replace('Write, Bash]', 'Write, Bash, Agent]').trimEnd()}\n\nDelegate file searches to a Haiku subagent.\n`);
  }
  const output = path.dirname(made[0].args[made[0].args.indexOf('--output-dir') + 1]);
  const usage = JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8'));
  assert.equal(usage.meta.arm, 'interleaved');
  assert.equal(usage.meta.effort, 'high');
  assert.equal(usage.meta.bossyEffort, undefined);
  assert.match(result.stdout, /^Start: claude-opus-5-5, bare, control and bossy at high\. /m);
  assert.deepEqual(usage.runs.map((run) => run.arm).sort(), ['bare', 'bare', 'bare', 'bare', 'bossy', 'bossy', 'bossy', 'bossy', 'control', 'control', 'control', 'control']);
  assert.match(result.stdout, /^fastapi-a\s+bare\s+2 of 2\s+0\.5000\s+900\s+30s\s+n\/a\s+0\s+0$/m);
  assert.match(result.stdout, /^fastapi-a\s+control\s+2 of 2\s+0\.4500\s/m);
  assert.match(result.stdout, /^fastapi-a\s+bossy\s+2 of 2\s+0\.4000\s+790\s+30s\s+n\/a\s+4\s+0$/m);
  assert.match(result.stdout, /^bossy \/ bare cost: 0\.80x \[0\.80, 0\.80\] n=2 \(target at most 0\.9x\)$/m);
  assert.match(result.stdout, /^control \/ bare cost: 0\.90x \[0\.90, 0\.90\] n=2$/m);
  assert.match(result.stdout, /^MET$/m);
});

test('--arm interleaved is NOT MET above 0.9x, MET when a bossy run left no session marker, and stops at the cost cap with whole triples', () => {
  const costly = interleavedProject();
  const above = bench(costly, ['--yes', '--arm', 'interleaved', '--runs', '1', '--case', 'fastapi-a'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_COSTS: JSON.stringify({ bare: 0.5, control: 0.5, bossy: 0.48 }) });
  assert.equal(above.status, 1, above.stdout + above.stderr);
  assert.match(above.stdout, /bossy \/ bare cost 0\.96x is above 0\.9x/);
  const unmarked = bench(interleavedProject(), ['--yes', '--arm', 'interleaved', '--runs', '1', '--case', 'fastapi-a'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_NO_MARKER: '1', FAKE_COSTS: JSON.stringify({ bare: 0.5, control: 0.5, bossy: 0.1 }) });
  assert.equal(unmarked.status, 0, unmarked.stdout + unmarked.stderr);
  assert.match(unmarked.stdout, /^MET$/m);
  const capped = interleavedProject();
  const stopped = bench(capped, ['--yes', '--arm', 'interleaved', '--runs', '2', '--max-cost-usd', '5'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_COSTS: JSON.stringify({ bare: 1, control: 1, bossy: 0.5 }) });
  assert.equal(stopped.status, 1, stopped.stdout + stopped.stderr);
  assert.equal(calls(capped).length, 6);
  assert.match(stopped.stdout, /cost cap stopped the run/);
});

test('--arm interleaved hands the calls of one group budgets that sum to at most the cap left before it', () => {
  const setup = interleavedProject();
  const result = bench(setup, ['--yes', '--arm', 'interleaved', '--runs', '1', '--case', 'fastapi-a,fastapi-b', '--max-cost-usd', '5'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_COSTS: JSON.stringify({ bare: 1, control: 1, bossy: 0.5 }) });
  assert.notEqual(result.status, 2, result.stdout + result.stderr);
  const budgetOf = (call) => Number(call.args[call.args.indexOf('--max-cost-usd') + 1]);
  const groupBudget = (name) => calls(setup).filter((call) => call.args.at(-1).replace(/-orchestrate$/, '') === name).reduce((total, call) => total + budgetOf(call), 0);
  assert.ok(groupBudget('fastapi-a') <= 5, `fastapi-a group got ${groupBudget('fastapi-a')} of $5 left`);
  assert.ok(groupBudget('fastapi-b') <= 2.5, `fastapi-b group got ${groupBudget('fastapi-b')} of $2.5 left`);
});

test('--arm interleaved past --max-minutes kills every group, keeps the finished triples in usage.json and is NOT MET naming the limit', async () => {
  const setup = interleavedProject();
  const marker = path.join(setup.root, 'grandchild-wrote');
  const result = bench(setup, ['--yes', '--arm', 'interleaved', '--runs', '1', '--max-minutes', '0.05'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_SLEEP_MS: '20000', FAKE_SLEEP_CASE: 'fastapi-b', FAKE_MARKER: marker, FAKE_COSTS: JSON.stringify({ bare: 0.5, control: 0.5, bossy: 0.1 }) });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /--max-minutes 0\.05/);
  assert.match(result.stdout, /^NOT MET$/m);
  const usage = interleavedUsage(setup);
  assert.deepEqual(usage.runs.map((run) => `${run.case} ${run.arm}`).sort(), ['fastapi-a bare', 'fastapi-a control', 'fastapi-a-orchestrate bossy']);
  assert.match(usage.meta.stopReason, /--max-minutes 0\.05/);
  await pause(3500);
  assert.equal(fs.existsSync(marker), false);
});

test('--arm interleaved stops when an arm writes no aggregate-result.json, keeps the finished triples in usage.json and is NOT MET', () => {
  const setup = interleavedProject();
  const result = bench(setup, ['--yes', '--arm', 'interleaved', '--runs', '1'], undefined, 0, { FAKE_INTERLEAVED: '1', FAKE_NO_AGGREGATE: 'fastapi-b', FAKE_COSTS: JSON.stringify({ bare: 0.5, control: 0.5, bossy: 0.1 }) });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /fastapi-b exited 0 and wrote no \S+aggregate-result\.json/);
  assert.match(result.stdout, /^NOT MET$/m);
  assert.equal(calls(setup).length, 6);
  const usage = interleavedUsage(setup);
  assert.deepEqual(usage.runs.map((run) => `${run.case} ${run.arm}`).sort(), ['fastapi-a bare', 'fastapi-a control', 'fastapi-a-orchestrate bossy']);
  assert.match(usage.meta.stopReason, /wrote no/);
});
