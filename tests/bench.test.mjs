import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { tempDir, writeFiles } from './harness.mjs';
import { FIXTURES, CASES, project, bench, variantRun, cleanMade, run, usage, pair, report, times, calls } from './bench-harness.mjs';

test('--dry-run prints the plan with model, effort, cases, run count and cap, and starts no run', () => {
  const setup = project();
  const result = bench(setup, ['--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Start: claude-opus-5-5 high in both arms/);
  assert.match(result.stdout, /small-quote-style, small-rename/);
  assert.match(result.stdout, /4 cases x 2 arms x 3 runs = 24 agent runs, 12 used by the report/);
  assert.match(result.stdout, /--max-cost-usd 10 /);
  assert.match(result.stdout, /--max-minutes 30 /);
  assert.match(result.stdout, /Add --yes to run it: it costs model usage/);
  assert.equal(fs.existsSync(setup.log), false);
});

test('the run subcommand without --yes prints the plan and starts no run', () => {
  const setup = project();
  const result = bench(setup, ['run', '--case', 'small-rename*']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Add --yes to run it/);
  assert.equal(fs.existsSync(setup.log), false);
});

const pastUsage = (startModel, costs) => JSON.stringify({ meta: { startModel }, runs: Object.entries(costs).map(([arm, costUsd]) => ({ arm, costUsd })) });

function pricedProject() {
  const setup = project();
  writeFiles(setup.root, {
    'evals-cost/data/20260101T000000Z-old.json': pastUsage('claude-opus-5-5', { bare: 5, bossy: 5 }),
    'evals-cost/data/20260102T000000Z-match.json': pastUsage('claude-opus-5-5', { bare: 0.1, bossy: 0.3, passive: 9 }),
    'evals-cost/data/20260103T000000Z-bare-only.json': pastUsage('claude-opus-5-5', { bare: 0.5 }),
    'evals-cost/data/20260104T000000Z-other-model.json': pastUsage('claude-sonnet-5-5', { bare: 7, bossy: 7 })
  });
  return setup;
}

test('the plan estimates planned runs times the mean run cost of the newest data file with the model and the planned arms', () => {
  const setup = pricedProject();
  const both = bench(setup, []);
  assert.equal(both.status, 0, both.stderr);
  assert.match(both.stdout, /20260102T000000Z-match\.json/);
  assert.match(both.stdout, /^Add --yes to run it: .*estimated \$4\.80 at list prices\.$/m);
  const bare = bench(setup, ['--arm', 'bare', '--dry-run']);
  assert.match(bare.stdout, /20260103T000000Z-bare-only\.json/);
  assert.match(bare.stdout, /^Add --yes to run it: .*estimated \$3\.00 at list prices\.$/m);
  assert.equal(fs.existsSync(setup.log), false);
});

test('an estimate above the cap says the run will stop early with partial results', () => {
  const result = bench(pricedProject(), ['--max-cost-usd', '4']);
  assert.match(result.stdout, /^Add --yes to run it: .*estimated \$4\.80 at list prices, above the \$4 cap, so it will stop early with partial results\.$/m);
});

test('with no data for the model the plan says the cost is unknown and the cap bounds it', () => {
  const result = bench(pricedProject(), ['--model', 'claude-haiku-5-5']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Add --yes to run it: .*cost unknown, bounded by the \$10 cap\.$/m);
});

test('without --yes it prints the plan only, and options change the plan', () => {
  const setup = project();
  const result = bench(setup, ['--case', 'small-rename*', '--runs', '2', '--model', 'claude-sonnet-5-5', '--effort', 'low', '--jobs', '8', '--max-cost-usd', '4']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Start: claude-sonnet-5-5 low in both arms/);
  assert.match(result.stdout, /2 cases x 2 arms x 2 runs = 8 agent runs, 4 used by the report/);
  assert.match(result.stdout, /Jobs: 8 at once/);
  assert.match(result.stdout, /--max-cost-usd 4/);
  assert.doesNotMatch(result.stdout, /small-quote-style/);
  assert.equal(fs.existsSync(setup.log), false);
});

test('--arm bossy plans only the -orchestrate folders with half the runs and runs the eval with --ablation none', () => {
  const setup = project();
  const plan = bench(setup, ['--arm', 'bossy', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Start: claude-opus-5-5 high in the bossy arm only/);
  assert.match(plan.stdout, /2 cases x 1 arm x 3 runs = 6 agent runs, 6 used by the report/);
  assert.match(plan.stdout, /--ablation none/);
  assert.match(plan.stdout, /--case \*-orchestrate/);
  const narrowed = bench(setup, ['--arm', 'bossy', '--case', 'small-rename*', '--dry-run']);
  assert.match(narrowed.stdout, /1 cases x 1 arm x 3 runs = 3 agent runs/);
  assert.match(narrowed.stdout, /--case small-rename\*-orchestrate/);
  bench(setup, ['--arm', 'bossy', '--yes', '--runs', '1']);
  const flags = JSON.parse(fs.readFileSync(setup.log, 'utf8')).args.join(' ');
  assert.match(flags, /--ablation none/);
  assert.match(flags, /--case \*-orchestrate/);
  assert.doesNotMatch(bench(setup, ['--dry-run']).stdout, /--ablation/);
  assert.equal(bench(setup, ['--arm', 'nope']).status, 2);
});

test('--arm bare plans one run per plain case and runs the eval with --tag bare on a temp copy without the plugin, which it removes', () => {
  const setup = project();
  writeFiles(setup.root, { 'evals-cost/small-rename/prompt.md': 'Rename it.\n' });
  const plan = bench(setup, ['--arm', 'bare', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Start: claude-opus-5-5 high in the bare arm only/);
  assert.match(plan.stdout, /2 cases x 1 arm x 3 runs = 6 agent runs, 6 used by the report/);
  assert.match(plan.stdout, /small-quote-style, small-rename \(2 case folders\)/);
  assert.match(plan.stdout, /--tag bare/);
  assert.match(plan.stdout, /claude plugin eval (?!\. )/);
  assert.doesNotMatch(plan.stdout, /--ablation/);
  const narrowed = bench(setup, ['--arm', 'bare', '--case', 'small-rename*', '--dry-run']);
  assert.match(narrowed.stdout, /1 cases x 1 arm x 3 runs = 3 agent runs, 3 used by the report/);
  const aggregate = path.join(setup.root, 'pluginless-aggregate.json');
  const only = { score: 1, passed: true, turns: 5, costUsd: 0.5, durationSeconds: 30, tracePath: 'e-/bare.jsonl' };
  fs.writeFileSync(aggregate, JSON.stringify({ cases: [{ name: 'small-rename', arms: { with: [only] } }] }));
  const ran = bench(setup, ['--arm', 'bare', '--case', 'small-rename', '--yes', '--runs', '1'], aggregate);
  assert.match(ran.stdout, /^no bossy runs in these files: pair them with a bossy usage\.json$/m, ran.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const target = call.args[2];
  assert.notEqual(target, '.');
  assert.equal(call.prompt, 'Rename it.\n');
  assert.equal(fs.existsSync(target), false);
  assert.match(call.args.join(' '), /--tag bare/);
  assert.doesNotMatch(call.args.join(' '), /--ablation/);
  const [output] = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  const usage = JSON.parse(fs.readFileSync(path.join(setup.root, 'evals-cost/results', output, 'usage.json'), 'utf8'));
  assert.deepEqual(usage.meta.cases, ['small-rename']);
  assert.deepEqual(usage.runs.map((stored) => [stored.case, stored.arm, stored.costUsd]), [['small-rename', 'bare', 0.5]]);
});

function heldoutProject(evalDir = 'evals-cost') {
  const setup = project();
  const prompt = (tags) => `---\ndescription: "case"\ntags: [${tags}]\n---\n\nDo it.\n`;
  const files = {};
  for (const name of CASES) files[`${evalDir}/${name}/prompt.md`] = prompt(name.endsWith('-orchestrate') ? 'cost' : 'cost, bare');
  files[`${evalDir}/build-dependent-tests/prompt.md`] = prompt('regression, bare');
  for (const name of ['heldout-parse', 'heldout-parse-orchestrate', 'build-dependent-tests', ...CASES]) files[`${evalDir}/${name}/case.yaml`] = `schema_version: "1.1"\nname: ${name}\n`;
  files[`${evalDir}/heldout-parse/prompt.md`] = prompt('heldout, heldout-bare');
  files[`${evalDir}/heldout-parse-orchestrate/prompt.md`] = prompt('heldout');
  writeFiles(setup.root, files);
  return setup;
}

const evalFlags = (setup) => JSON.parse(fs.readFileSync(setup.log, 'utf8')).args.join(' ');

test('without --case the bench skips heldout-* cases in evals-cost in the plan and the eval, and runs them when --case names them', () => {
  const setup = heldoutProject();
  const plan = bench(setup, ['--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.doesNotMatch(plan.stdout, /heldout/);
  assert.match(plan.stdout, /5 cases x 2 arms/);
  bench(setup, ['--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare cost regression$/);
  bench(setup, ['--arm', 'bossy', '--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare cost regression --case \*-orchestrate$/);
  bench(setup, ['--arm', 'bare', '--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare$/);
  const named = bench(setup, ['--case', 'heldout-*', '--dry-run']);
  assert.match(named.stdout, /Pairs in evals-cost: heldout-parse \(2 case folders\)/);
  bench(setup, ['--case', 'heldout-*', '--yes', '--runs', '1']);
  assert.doesNotMatch(evalFlags(setup), /--tag/);
  bench(setup, ['--arm', 'bare', '--case', 'heldout-parse', '--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare heldout-bare probe-bare --case heldout-parse$/);
});

function probeProject() {
  const setup = heldoutProject();
  const prompt = (tags) => `---\ndescription: "case"\ntags: [${tags}]\n---\n\nDo it.\n`;
  const files = {};
  for (const name of ['probe-x', 'probe-x-orchestrate']) files[`evals-cost/${name}/case.yaml`] = `schema_version: "1.1"\nname: ${name}\n`;
  files['evals-cost/probe-x/prompt.md'] = prompt('probe, probe-bare');
  files['evals-cost/probe-x-orchestrate/prompt.md'] = prompt('probe');
  writeFiles(setup.root, files);
  return setup;
}

test('without --case the bench lists no probe-* case and keeps probe tags out of the tuning tags, and --arm bare --case adds probe-bare', () => {
  const setup = probeProject();
  const plan = bench(setup, ['--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.doesNotMatch(plan.stdout, /probe/);
  assert.match(plan.stdout, /5 cases x 2 arms/);
  bench(setup, ['--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare cost regression$/);
  const named = bench(setup, ['--case', 'probe-*', '--dry-run']);
  assert.match(named.stdout, /Pairs in evals-cost: probe-x \(2 case folders\)/);
  bench(setup, ['--arm', 'bare', '--case', 'probe-x', '--yes', '--runs', '1']);
  assert.match(evalFlags(setup), /--tag bare heldout-bare probe-bare --case probe-x$/);
});

test('heldout-* cases in another eval dir are not skipped', () => {
  const setup = heldoutProject('evals');
  const plan = bench(setup, ['--eval-dir', 'evals', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /heldout-parse/);
});

for (const [label, trace] of [['a missing trace file', 'gone.jsonl'], ['a trace with no result line', 'no-result.jsonl'], ['a cut-off last line', 'cut-off.jsonl']]) {
  test(`${label} marks the run no trace, still writes usage.json and keeps its temp dir`, () => {
    const { result, made, usage } = variantRun((aggregate) => {
      aggregate.cases[0].arms.without[0].tracePath = `keep-/${trace}`;
    });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(usage, 'usage.json written');
    const bad = usage.runs.find((entry) => entry.case === 'small-rename' && entry.arm === 'bare');
    assert.equal(bad.tokens, null);
    assert.equal(bad.note, 'no trace');
    assert.equal(usage.runs.length, 2);
    assert.match(result.stdout, /small-rename\s+no data/);
    assert.match(result.stdout, /^NOT MET$/m);
    assert.deepEqual(made.map((dir) => fs.existsSync(dir)), [false, true, false, false]);
    cleanMade(made);
  });
}

test('a missing trace path marks the run no trace', () => {
  const { usage, made, result } = variantRun((aggregate) => {
    delete aggregate.cases[0].arms.without[0].tracePath;
  });
  assert.equal(usage.runs.find((entry) => entry.arm === 'bare').note, 'no trace');
  assert.match(result.stdout, /^NOT MET$/m);
  cleanMade(made);
});

test('a run with no costUsd prints no data and is NOT MET, never NaN', () => {
  const { result, made } = variantRun((aggregate) => {
    delete aggregate.cases[0].arms.without[0].costUsd;
  });
  assert.doesNotMatch(result.stdout, /NaN/);
  assert.match(result.stdout, /^NOT MET$/m);
  assert.match(result.stdout, /pooled cost saved: no data/);
  assert.match(result.stdout, /small-rename\s+\S+ saved\s+\S+ saved\s+\S+ saved\s+no data/);
  cleanMade(made);
});

test('a run with no seconds prints no data and is NOT MET', () => {
  const { result, made } = variantRun((aggregate) => {
    delete aggregate.cases[1].arms.with[0].durationSeconds;
  });
  assert.doesNotMatch(result.stdout, /NaN/);
  assert.match(result.stdout, /pooled time saved: no data/);
  assert.match(result.stdout, /^NOT MET$/m);
  cleanMade(made);
});

test('--yes runs the eval with the pinned model and effort and writes usage.json per used run', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1', '--jobs', '4', '--max-cost-usd', '2']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  assert.equal(call.effort, 'high');
  assert.equal(fs.realpathSync(call.cwd), fs.realpathSync(setup.root));
  const flags = call.args.join(' ');
  assert.match(flags, /^plugin eval \. --eval-dir evals-cost --scaffold --trust-plugin --no-publish --keep-temp --model claude-opus-5-5 --allow-tools Bash Edit Write Agent Skill /);
  assert.match(flags, /--runs 1 -j 4 --max-cost-usd 2/);
  assert.match(flags, /--max-cost-usd 2/);
  assert.match(flags, /--case small-rename\*/);
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  assert.match(path.relative(fs.realpathSync(setup.root), fs.realpathSync(output)), /^evals-cost\/results\/\d{8}T\d{6}Z-claude-opus-5-5-high$/);

  const usage = JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8'));
  assert.equal(usage.meta.startModel, 'claude-opus-5-5');
  assert.equal(usage.meta.effort, 'high');
  assert.equal(usage.meta.runs, 1);
  assert.equal(usage.meta.claudeVersion, '9.9.9');
  assert.match(usage.meta.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(usage.runs, [
    { case: 'small-rename', arm: 'bare', passed: true, hidden: null, score: 1, seconds: 40, costUsd: 0.5, tokens: { input: 100, output: 900, cacheRead: 8000, cacheWrite: 1000, total: 10000 }, seniorTokens: 10000, leadModel: 'claude-opus-5-5', maxReplyTokens: 0, turns: 5, agentCalls: 0, bossyScriptCalls: 0, linesAdded: null, linesRemoved: null },
    { case: 'small-rename-orchestrate', arm: 'bossy', passed: true, hidden: null, score: 1, seconds: 30, costUsd: 0.3, tokens: { input: 60, output: 790, cacheRead: 4500, cacheWrite: 750, total: 6100 }, seniorTokens: 1950, leadModel: 'claude-sonnet-5-5', maxReplyTokens: 1001, turns: 7, agentCalls: 2, bossyScriptCalls: 0, linesAdded: null, linesRemoved: null }
  ]);
  assert.match(result.stdout, /bossy lead: claude-sonnet-5-5/);
  assert.match(result.stdout, /^MET$/m);
});

for (const [label, trace, agentCalls, bossyScriptCalls] of [
  ['a direct one-file run', 'direct.jsonl', 0, 0],
  ['a route-memory pick named by the repo path', 'route-pick.jsonl', 0, 1],
  ['a route-memory record named by the plugin root variable', 'route-record.jsonl', 0, 1],
  ['a route-memory pick run as a bossy command', 'route-bossy-command.jsonl', 0, 1],
  ["the workspace's own scripts dir", 'workspace-scripts.jsonl', 0, 0]
]) {
  test(`${label} counts ${agentCalls} Agent calls of the lead and ${bossyScriptCalls} bossy script calls, in usage.json and the report`, () => {
    const { result, made, usage } = variantRun((aggregate) => {
      aggregate.cases[1].arms.with[0].tracePath = `e-/${trace}`;
    });
    const counted = usage.runs.find((entry) => entry.arm === 'bossy');
    assert.deepEqual([counted.agentCalls, counted.bossyScriptCalls], [agentCalls, bossyScriptCalls]);
    assert.match(result.stdout, /^Case\s+Agent calls bare\s+Agent calls bossy\s+Script calls bare\s+Script calls bossy$/m);
    assert.match(result.stdout, new RegExp(`^small-rename\\s+0\\s+${agentCalls}\\s+0\\s+${bossyScriptCalls}$`, 'm'));
    cleanMade(made);
  });
}

test('--yes removes the kept e- temp dirs directly under the tmp dir and nothing else', () => {
  const setup = project();
  const aggregate = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'aggregate-result.json'), 'utf8'));
  aggregate.cases[0].arms.with[0].tracePath = 'keep-/bossy.jsonl';
  const variant = path.join(setup.root, 'variant.json');
  fs.writeFileSync(variant, JSON.stringify(aggregate));
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], variant);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const made = JSON.parse(fs.readFileSync(setup.made, 'utf8'));
  const kept = made.filter((dir) => fs.existsSync(dir)).map((dir) => path.basename(dir).slice(0, 5));
  assert.deepEqual(kept, ['keep-']);
  assert.equal(path.dirname(made[0]), os.tmpdir());
  cleanMade(made);
});

test('--keep-traces copies each used run\'s trace beside usage.json as traces/<case>-<n>.jsonl and still removes the temp dirs', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--keep-traces', '--case', 'small-rename*']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const traces = path.join(call.args[call.args.indexOf('--output-dir') + 1], 'traces');
  assert.deepEqual(fs.readdirSync(traces).sort(), ['small-rename-1.jsonl', 'small-rename-orchestrate-1.jsonl']);
  assert.equal(fs.readFileSync(path.join(traces, 'small-rename-1.jsonl'), 'utf8'), fs.readFileSync(path.join(FIXTURES, 'bare.jsonl'), 'utf8'));
  assert.equal(fs.readFileSync(path.join(traces, 'small-rename-orchestrate-1.jsonl'), 'utf8'), fs.readFileSync(path.join(FIXTURES, 'bossy.jsonl'), 'utf8'));
  const made = JSON.parse(fs.readFileSync(setup.made, 'utf8'));
  assert.deepEqual(made.filter((dir) => fs.existsSync(dir)), []);
});

test('--keep-traces saves each run\'s workspace changes since the scaffold commit, new files included, as traces/<case>-<n>.diff', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--keep-traces', '--case', 'small-rename*'], path.join(FIXTURES, 'aggregate-result.json'), 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const traces = path.join(call.args[call.args.indexOf('--output-dir') + 1], 'traces');
  const diff = fs.readFileSync(path.join(traces, 'small-rename-orchestrate-1.diff'), 'utf8');
  assert.match(diff, /^-export const total = 1;$/m);
  assert.match(diff, /^\+export const total = 2;$/m);
  assert.match(diff, /^\+export const added = true;$/m);
  const made = JSON.parse(fs.readFileSync(setup.made, 'utf8'));
  assert.deepEqual(made.filter((dir) => fs.existsSync(dir)), []);
});

function failedVariant(setup, failIndex) {
  const aggregate = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'aggregate-result.json'), 'utf8'));
  if (failIndex !== null) {
    aggregate.cases[1].arms.with[0].passed = false;
    aggregate.cases[1].arms.with[0].score = 0;
  }
  const variant = path.join(setup.root, 'variant.json');
  fs.writeFileSync(variant, JSON.stringify(aggregate));
  return variant;
}

test('without --keep-traces a failed run keeps its trace and workspace diff and a passed run leaves nothing', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], failedVariant(setup, 0), 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const traces = path.join(call.args[call.args.indexOf('--output-dir') + 1], 'traces');
  assert.deepEqual(fs.readdirSync(traces).sort(), ['small-rename-orchestrate-1.diff', 'small-rename-orchestrate-1.jsonl']);
  assert.match(fs.readFileSync(path.join(traces, 'small-rename-orchestrate-1.diff'), 'utf8'), /^\+export const added = true;$/m);
  const made = JSON.parse(fs.readFileSync(setup.made, 'utf8'));
  assert.deepEqual(made.filter((dir) => fs.existsSync(dir)), []);
});

test('without --keep-traces a run whose passed is missing or null keeps its trace and workspace diff', () => {
  const setup = project();
  const aggregate = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'aggregate-result.json'), 'utf8'));
  delete aggregate.cases[0].arms.without[0].passed;
  aggregate.cases[1].arms.with[0].passed = null;
  const variant = path.join(setup.root, 'variant.json');
  fs.writeFileSync(variant, JSON.stringify(aggregate));
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], variant, 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const traces = path.join(call.args[call.args.indexOf('--output-dir') + 1], 'traces');
  assert.deepEqual(fs.readdirSync(traces).sort(), ['small-rename-1.diff', 'small-rename-1.jsonl', 'small-rename-orchestrate-1.diff', 'small-rename-orchestrate-1.jsonl']);
});

const HIDDEN_TOTAL = (total) => `import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
test('cart total', () => assert.match(fs.readFileSync('cart.js', 'utf8'), /total = ${total};/));
`;

test('a run the eval passed counts as passed only when its hidden tests all pass: the failing one keeps trace and diff, and usage.json holds the hidden count', () => {
  const setup = project();
  writeFiles(setup.root, { 'evals-cost/small-rename/hidden/total.test.mjs': HIDDEN_TOTAL(2), 'evals-cost/small-rename-orchestrate/hidden/total.test.mjs': HIDDEN_TOTAL(3) });
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], undefined, 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  const { runs } = JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8'));
  assert.deepEqual(runs.map(({ case: name, passed, hidden }) => [name, passed, hidden]), [['small-rename', true, '1/1'], ['small-rename-orchestrate', false, '0/1']]);
  assert.deepEqual(fs.readdirSync(path.join(output, 'traces')).sort(), ['small-rename-orchestrate-1.diff', 'small-rename-orchestrate-1.jsonl']);
});

test('a run with hidden tests and no workspace is stored as failed with a note and keeps its trace', () => {
  const setup = project();
  writeFiles(setup.root, { 'evals-cost/small-rename/hidden/total.test.mjs': HIDDEN_TOTAL(2) });
  const result = bench(setup, ['--yes', '--case', 'small-rename', '--arm', 'bare']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  const [only] = JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8')).runs;
  assert.deepEqual([only.passed, only.hidden, only.note], [false, null, 'hidden tests not run: no workspace']);
  assert.deepEqual(fs.readdirSync(path.join(output, 'traces')), ['small-rename-1.jsonl']);
});

test('without --keep-traces and with every run passed, no traces dir is written', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], failedVariant(setup, null), 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  assert.equal(fs.existsSync(path.join(call.args[call.args.indexOf('--output-dir') + 1], 'traces')), false);
});

test('each run sets BOSSY_ROUTE_MEMORY to route-memory.jsonl in its own output dir, over an inherited value', () => {
  const setup = project();
  const inherited = path.join(setup.root, 'real-outcomes.jsonl');
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1'], undefined, 0, { BOSSY_ROUTE_MEMORY: inherited });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  assert.equal(call.routeMemory, path.join(output, 'route-memory.jsonl'));
});

function hashesOf(setup, files) {
  writeFiles(setup.root, files);
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const [output] = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  return JSON.parse(fs.readFileSync(path.join(setup.root, 'evals-cost/results', output, 'usage.json'), 'utf8')).meta.caseHashes;
}

test('the run meta holds a hash per case that changes with its prompt, scaffold, grader or hidden test and not with other files', () => {
  const files = { 'evals-cost/small-rename/prompt.md': 'Rename it.\n', 'evals-cost/small-rename/scaffold.sh': 'echo a\n', 'evals-cost/small-rename/graders/g.md': 'one\n', 'evals-cost/small-rename-orchestrate/prompt.md': 'Rename it.\n' };
  const base = hashesOf(project(), files);
  assert.deepEqual(Object.keys(base).sort(), ['small-rename', 'small-rename-orchestrate']);
  assert.match(base['small-rename'], /^[0-9a-f]{16}$/);
  assert.notEqual(base['small-rename'], base['small-rename-orchestrate']);
  assert.deepEqual(hashesOf(project(), { ...files, 'evals-cost/small-rename/solution.sh': 'echo fix\n' }), base);
  for (const change of [{ 'evals-cost/small-rename/prompt.md': 'Rename it now.\n' }, { 'evals-cost/small-rename/scaffold.sh': 'echo b\n' }, { 'evals-cost/small-rename/graders/g.md': 'two\n' }, { 'evals-cost/small-rename/hidden/a.test.mjs': 'x\n' }]) {
    const changed = hashesOf(project(), { ...files, ...change });
    assert.notEqual(changed['small-rename'], base['small-rename'], JSON.stringify(Object.keys(change)));
    assert.equal(changed['small-rename-orchestrate'], base['small-rename-orchestrate']);
  }
});

test('--arm passive runs the plain prompts with bossy loaded: bare folders, --tag bare, --ablation none, the with arm stored as passive', () => {
  const setup = project();
  const plan = bench(setup, ['--arm', 'passive', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Start: claude-opus-5-5 high in the passive arm only/);
  assert.match(plan.stdout, /2 cases x 1 arm x 3 runs = 6 agent runs, 6 used by the report/);
  assert.match(plan.stdout, /small-quote-style, small-rename \(2 case folders\)/);
  assert.match(plan.stdout, /--ablation none --tag bare/);
  assert.equal(bench(setup, ['--arm', 'passive', '--skill-effort']).status, 2);
  const ran = bench(setup, ['--arm', 'passive', '--yes', '--runs', '1']);
  const flags = JSON.parse(fs.readFileSync(setup.log, 'utf8')).args.join(' ');
  assert.match(flags, /--ablation none --tag bare/);
  const [output] = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  const stored = JSON.parse(fs.readFileSync(path.join(setup.root, 'evals-cost/results', output, 'usage.json'), 'utf8'));
  assert.deepEqual(stored.meta.cases, ['small-quote-style', 'small-rename']);
  assert.deepEqual(Object.keys(stored.meta.caseHashes), ['small-quote-style', 'small-rename']);
  const rename = stored.runs.filter((entry) => entry.case === 'small-rename');
  assert.deepEqual(rename.map((entry) => [entry.arm, entry.costUsd]), [['passive', 0.4]]);
  assert.ok(stored.runs.every((entry) => entry.arm === 'passive'), ran.stdout);
});

test('--arm bare-passive runs the plain prompts in both arms, stores without as bare and with as passive, and prints the passive report', () => {
  const setup = project();
  const plan = bench(setup, ['--arm', 'bare-passive', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Start: claude-opus-5-5 high in the bare and passive arms/);
  assert.match(plan.stdout, /2 cases x 2 arms x 3 runs = 12 agent runs, 12 used by the report/);
  assert.match(plan.stdout, /small-quote-style, small-rename \(2 case folders\)/);
  assert.match(plan.stdout, /--tag bare/);
  assert.doesNotMatch(plan.stdout, /--ablation/);
  assert.equal(bench(setup, ['--arm', 'bare-passive', '--skill-effort']).status, 2);
  const ran = bench(setup, ['--arm', 'bare-passive', '--yes', '--runs', '1']);
  const [output] = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  const stored = JSON.parse(fs.readFileSync(path.join(setup.root, 'evals-cost/results', output, 'usage.json'), 'utf8'));
  assert.deepEqual(stored.runs.filter((entry) => entry.case === 'small-rename').map((entry) => [entry.arm, entry.costUsd]), [['bare', 0.5], ['passive', 0.4]]);
  assert.match(ran.stdout, /^Case\s.*Passes bare\s+Passes passive\s/m);
});

test('with the user\'s global mode full every arm runs, each child sees its own BOSSY_HOME with mode off, and the user\'s mode file is untouched', () => {
  const setup = project();
  const home = tempDir('home-');
  writeFiles(home, { '.claude/bossy/mode': 'full\n' });
  const modeFile = path.join(home, '.claude/bossy/mode');
  const before = fs.statSync(modeFile).mtimeMs;
  for (const arm of ['bossy', 'both', 'bare', 'passive', 'bare-passive']) {
    const result = bench(setup, ['--yes', '--arm', arm, '--runs', '1'], undefined, 0, { HOME: home });
    assert.doesNotMatch(result.stderr, /\/bossy off/, arm);
    const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
    assert.equal(call.homeMode, 'off\n', arm);
    assert.ok(!path.resolve(call.bossyHome).startsWith(path.resolve(home)), arm);
    fs.rmSync(setup.log);
  }
  assert.equal(fs.readFileSync(modeFile, 'utf8'), 'full\n');
  assert.equal(fs.statSync(modeFile).mtimeMs, before);
});

test('every eval PATH holds a folder above the files npm runs, since the eval sandbox reads only PATH folders under a denied home', () => {
  const npmCommand = process.env.PATH.split(path.delimiter).map((dir) => path.join(dir, 'npm')).find((file) => fs.existsSync(file));
  const npmPackage = path.dirname(path.dirname(fs.realpathSync(npmCommand)));
  const setup = project();
  bench(setup, ['--yes', '--runs', '1', '--arm', 'bossy'], undefined, 0);
  for (const call of calls(setup)) assert.ok(call.pathDirs.some((dir) => npmPackage.startsWith(`${dir}${path.sep}`)), `${npmPackage} is under no PATH folder`);
});

test('every eval turns off the npm update check, which the eval sandbox blocks as a network call', () => {
  const setup = project();
  bench(setup, ['--yes', '--runs', '1', '--arm', 'bossy'], undefined, 0);
  for (const call of calls(setup)) assert.equal(call.npmUpdateNotifier, 'false');
});

test('a bossy run that left no session marker under the bench BOSSY_HOME still counts, since claude plugin eval seals each run in its own home', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1'], undefined, 0, { FAKE_NO_MARKER: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^MET$/m);
});

test('each run in usage.json holds the lines added and removed since the scaffold commit', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], undefined, 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const { runs } = JSON.parse(fs.readFileSync(path.join(call.args[call.args.indexOf('--output-dir') + 1], 'usage.json'), 'utf8'));
  assert.deepEqual(runs.map(({ linesAdded, linesRemoved }) => [linesAdded, linesRemoved]), [[2, 1], [2, 1]]);
});
