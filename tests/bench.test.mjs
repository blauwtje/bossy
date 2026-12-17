import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/bench.mjs');
const FIXTURES = path.join(REPOSITORY_ROOT, 'tests/fixtures/bench');
const CASES = ['small-rename', 'small-rename-orchestrate', 'small-quote-style', 'small-quote-style-orchestrate'];

const FAKE_CLAUDE = `
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('9.9.9 (Claude Code)');
  process.exit(0);
}
const home = process.env.BOSSY_HOME;
const modeFile = home ? path.join(home, '.claude', 'bossy', 'mode') : null;
const evalDir = args[args.indexOf('--eval-dir') + 1];
const caseName = args.includes('--case') ? args[args.indexOf('--case') + 1] : null;
const isSlow = Boolean(process.env.FAKE_SLEEP_MS) && (!process.env.FAKE_SLEEP_CASE || caseName?.replace(/-orchestrate$/, '') === process.env.FAKE_SLEEP_CASE);
if (process.env.FAKE_MARKER && isSlow) spawn(process.execPath, ['-e', "setTimeout(() => require('fs').writeFileSync(process.env.FAKE_MARKER, 'x'), 3000)"], { stdio: 'ignore' });
const caseDir = caseName ? path.resolve(args[2], evalDir, caseName) : null;
const call = { args, pathFirst: process.env.PATH.split(path.delimiter)[0], pathDirs: process.env.PATH.split(path.delimiter), npmUpdateNotifier: process.env.NPM_CONFIG_UPDATE_NOTIFIER, effort: process.env.CLAUDE_CODE_EFFORT_LEVEL, routeMemory: process.env.BOSSY_ROUTE_MEMORY, cwd: process.cwd(), bossyHome: home, homeMode: modeFile && fs.existsSync(modeFile) ? fs.readFileSync(modeFile, 'utf8') : null, prompt: caseDir && fs.existsSync(path.join(caseDir, 'prompt.md')) ? fs.readFileSync(path.join(caseDir, 'prompt.md'), 'utf8') : null, hasRepos: caseDir ? fs.existsSync(path.join(caseDir, '..', 'repos', 'repo.tar.gz')) : null, reposLinked: caseDir && fs.existsSync(path.join(caseDir, '..', 'repos')) ? fs.lstatSync(path.join(caseDir, '..', 'repos')).isSymbolicLink() : null, started: Date.now() };
fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify(call));
if (isSlow) {
  process.on('SIGTERM', () => {});
  await new Promise((resolve) => setTimeout(resolve, Number(process.env.FAKE_SLEEP_MS)));
}
fs.appendFileSync(process.env.FAKE_LOG + 'l', JSON.stringify({ ...call, finished: Date.now() }) + '\\n');
const output = args[args.indexOf('--output-dir') + 1];
const arm = args.includes('--ablation') ? 'bossy' : evalDir;
const fakeCosts = JSON.parse(process.env.FAKE_COSTS ?? '{}');
const aggregate = process.env.FAKE_INTERLEAVED
  ? { cases: [{ name: caseName, arms: { with: [{ score: 1, passed: true, turns: 5, costUsd: fakeCosts[(arm === 'bossy' ? 'bossy ' : '') + args[args.indexOf('--model') + 1] + ' ' + process.env.CLAUDE_CODE_EFFORT_LEVEL] ?? fakeCosts[arm] ?? 0.5, durationSeconds: 30, tracePath: arm === 'bossy' ? 'e-/bossy.jsonl' : 'e-/bare.jsonl' }] } }] }
  : JSON.parse(fs.readFileSync(process.env.FAKE_AGGREGATE, 'utf8'));
const made = [];
for (const entry of aggregate.cases) {
  for (const runs of Object.values(entry.arms)) {
    for (const run of runs) {
      if (!run.tracePath) continue;
      const [prefix, trace] = run.tracePath.split('/');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
      fs.mkdirSync(path.join(root, 'out'));
      fs.mkdirSync(path.join(root, 'home'), { mode: 0o000 });
      const source = path.join(process.env.FAKE_FIXTURES, trace);
      const text = fs.existsSync(source) ? fs.readFileSync(source, 'utf8').replaceAll('__REPO_ROOT__', process.cwd()) : null;
      if (text !== null) fs.writeFileSync(path.join(root, 'out', 'trace.jsonl'), text);
      const sessionId = text?.match(/"session_id":"([^"]+)"/)?.[1];
      if (home && sessionId && !process.env.FAKE_NO_MARKER) {
        fs.mkdirSync(path.join(home, '.claude', 'bossy', 'sessions'), { recursive: true });
        fs.writeFileSync(path.join(home, '.claude', 'bossy', 'sessions', sessionId), '');
      }
      if (process.env.FAKE_WORKSPACE) {
        const workspace = path.join(root, 'sealed', 'home', 'cwd');
        fs.mkdirSync(workspace, { recursive: true });
        const git = (...gitArgs) => execFileSync('git', ['-C', workspace, '-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', ...gitArgs]);
        git('init', '-q');
        fs.writeFileSync(path.join(workspace, 'cart.js'), 'export const total = 1;\\n');
        git('add', '-A');
        git('commit', '-qm', 'scaffold');
        fs.writeFileSync(path.join(workspace, 'cart.js'), 'export const total = 2;\\n');
        fs.writeFileSync(path.join(workspace, 'new.js'), 'export const added = true;\\n');
        fs.chmodSync(path.join(root, 'sealed'), 0o000);
      }
      run.tracePath = path.join(root, 'out', 'trace.jsonl');
      made.push(root);
    }
  }
}
fs.mkdirSync(output, { recursive: true });
if (process.env.FAKE_NO_AGGREGATE !== caseName) fs.writeFileSync(path.join(output, 'aggregate-result.json'), JSON.stringify(aggregate));
fs.writeFileSync(process.env.FAKE_MADE, JSON.stringify(made));
process.exit(Number(process.env.FAKE_STATUS ?? 0));
`;

function project() {
  const root = tempDir('bench-');
  writeFiles(root, Object.fromEntries(CASES.map((name) => [`evals-cost/${name}/case.yaml`, `schema_version: "1.1"\nname: ${name}\n`])));
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude'), `#!${process.execPath}\n${FAKE_CLAUDE}`, { mode: 0o755 });
  return { root, bin, log: path.join(root, 'claude-call.json'), made: path.join(root, 'made.json') };
}

function bench({ root, bin, log, made }, args, aggregate = path.join(FIXTURES, 'aggregate-result.json'), status = 0, extraEnv = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAKE_LOG: log, FAKE_MADE: made, FAKE_FIXTURES: FIXTURES, FAKE_AGGREGATE: aggregate, FAKE_STATUS: String(status), ...extraEnv }
  });
}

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

test('an eval that runs past --max-minutes is killed, and the message names the limit and the output dir', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--max-minutes', '0.02'], undefined, 0, { FAKE_SLEEP_MS: '20000' });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /--max-minutes 0\.02/);
  assert.match(result.stderr, /evals-cost\/results\/\d{8}T\d{6}Z-claude-opus-5-5-high/);
  assert.equal(fs.existsSync(setup.made), false);
});

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

test('a glob that matches no case fails with a message', () => {
  const result = bench(project(), ['--case', 'nothing*']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no case/);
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

test('options that are unknown, inherited, valueless or dash-led fail with exit 2', () => {
  for (const args of [['--fast'], ['--toString'], ['--constructor', 'x'], ['--model', '--yes'], ['--model'], ['--runs', '0'], ['--jobs', '0'], ['--jobs', '9'], ['--jobs', 'x'], ['--max-cost-usd', '0'], ['--max-cost-usd', 'abc'], ['--max-cost-usd', '-3'], ['--max-cost-usd', '10.5'], ['--max-minutes', '0'], ['--max-minutes', 'abc'], ['--max-minutes', '31']]) {
    const result = bench(project(), args);
    assert.equal(result.status, 2, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
    assert.match(result.stderr, /usage: node scripts\/bench\.mjs/);
  }
});

function variantRun(mutate, status = 0) {
  const setup = project();
  const aggregate = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'aggregate-result.json'), 'utf8'));
  mutate(aggregate);
  const variant = path.join(setup.root, 'variant.json');
  fs.writeFileSync(variant, JSON.stringify(aggregate));
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1'], variant, status);
  const output = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  const usagePath = path.join(setup.root, 'evals-cost/results', output[0], 'usage.json');
  const made = fs.existsSync(setup.made) ? JSON.parse(fs.readFileSync(setup.made, 'utf8')) : [];
  return { result, made, usage: fs.existsSync(usagePath) ? JSON.parse(fs.readFileSync(usagePath, 'utf8')) : null };
}

function cleanMade(made) {
  for (const dir of made.filter((entry) => fs.existsSync(entry))) {
    fs.chmodSync(path.join(dir, 'home'), 0o700);
    fs.rmSync(dir, { recursive: true });
  }
}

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

test('a case with no runs after the cost cap stopped the eval shows no runs and NOT MET with the reason', () => {
  const { result, made, usage } = variantRun((aggregate) => {
    aggregate.cases = [];
  }, 2);
  assert.equal(usage.meta.evalStatus, 2);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename\s+no runs/);
  assert.match(result.stdout, /small-rename: no bare runs \(case small-rename\): cost cap stopped the run/);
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

const META = { startModel: 'claude-opus-5-5', effort: 'high', runs: 3, date: '2026-12-06', claudeVersion: '9.9.9' };

const run = (name, arm, { cost = 1, seconds = 100, total = 1000, senior = total, passed = true, reply = 0, lead, output = 0, turns = 5 } = {}) => ({
  case: name,
  arm,
  passed,
  score: passed ? 1 : 0,
  seconds,
  costUsd: cost,
  tokens: { input: 0, output, cacheRead: 0, cacheWrite: 0, total },
  seniorTokens: senior,
  leadModel: lead ?? (arm === 'bossy' ? 'claude-sonnet-5-5' : 'claude-opus-5-5'),
  maxReplyTokens: reply,
  turns
});

const usage = (runs, meta = META) => JSON.stringify({ meta, runs });

const pair = (base, bare, bossy) => [
  ...bare.map((options) => run(base, 'bare', options)),
  ...bossy.map((options) => run(`${base}-orchestrate`, 'bossy', options))
];

function report(files, extra = []) {
  const root = tempDir('report-');
  const names = files.map((_, index) => `usage-${index}.json`);
  writeFiles(root, Object.fromEntries(files.map((text, index) => [names[index], text])));
  return spawnSync(process.execPath, [SCRIPT, 'report', ...names.map((name) => path.join(root, name)), ...extra], { encoding: 'utf8' });
}

test('the header names start model, effort, bossy lead, cases, runs, date and claude version', () => {
  const result = report([usage(pair('small-rename', [{}, {}, {}], [{ cost: 0.5 }, { cost: 0.5 }, { cost: 0.5 }]))]);
  assert.match(result.stdout, /^Start: claude-opus-5-5 high in both arms\. bossy lead: claude-sonnet-5-5\. 1 cases, 3 runs per arm, 2026-12-06, claude 9\.9\.9$/m);
});

test('each case row shows tokens, senior tokens, time and cost saved in percent, passes and the largest reply', () => {
  const result = report([usage(pair('small-rename',
    [{ cost: 1, seconds: 100, total: 1000, senior: 1000 }, { cost: 1, seconds: 100, total: 1000, senior: 1000 }],
    [{ cost: 0.6, seconds: 75, total: 500, senior: 100, reply: 300 }, { cost: 0.6, seconds: 75, total: 500, senior: 100, reply: 900, passed: false }]))]);
  assert.match(result.stdout, /small-rename\s+50% saved\s+90% saved\s+25% saved\s+40% saved\s+2 of 2\s+1 of 2\s+900/);
  assert.doesNotMatch(result.stdout, /\$/);
});

test('negative savings print as more, never hidden', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1, seconds: 100, total: 1000 }], [{ cost: 1.5, seconds: 120, total: 1100, senior: 0 }]))]);
  assert.match(result.stdout, /small-rename\s+10% more\s+100% saved\s+20% more\s+50% more/);
});

test('cost saved of at least 20 percent, equal passes and small replies are MET and exit 0', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.8, reply: 2000 }]))]);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /^MET$/m);
});

test('cost saved under 20 percent is NOT MET and exits 1 with the reason', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.9 }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^NOT MET$/m);
  assert.match(result.stdout, /pooled cost saved is 10%, below 20%/);
});

test('fewer bossy passes than bare passes is NOT MET and names the case', () => {
  const result = report([usage(pair('small-rename', [{}, {}], [{ cost: 0.1 }, { cost: 0.1, passed: false }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: bossy passes 1 of 2 against 2 of 2 bare/);
});

test('a worker reply above 2000 tokens is NOT MET', () => {
  const result = report([usage(pair('small-rename', [{}], [{ cost: 0.1, reply: 2001 }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /largest worker reply is 2001 tokens, above 2000/);
});

test('the pooled line weighs each case by its mean, across cases and files', () => {
  const result = report([
    usage(pair('a', [{ cost: 1 }], [{ cost: 0.5 }])),
    usage([...pair('b', [{ cost: 3 }], [{ cost: 2.5 }]), run('a', 'bare', { cost: 1 })])
  ]);
  assert.match(result.stdout, /^Start: .* 2 cases, 1, 2 runs per arm/m);
  assert.match(result.stdout, /pooled\s+0% saved\s+0% saved\s+0% saved\s+25% saved/);
  assert.match(result.stdout, /^MET$/m);
});

test('a case with no bossy sibling or no bare case is NOT MET and names the missing side', () => {
  const result = report([usage([run('small-rename', 'bare'), run('other-orchestrate', 'bossy')])]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: no bossy runs \(case small-rename-orchestrate\)/);
  assert.match(result.stdout, /other: no bare runs \(case other\)/);
});

test('one arm only: the header names that arm and counts its cases, rows show its passes, and one line names the missing arm', () => {
  const bareOnly = report([usage([...pair('a', [{ cost: 1 }, { cost: 1, passed: false }], []), ...pair('b', [{ cost: 1 }, { cost: 1 }], [])], { ...META, startModel: 'claude-sonnet-5-5', effort: 'medium' })]);
  assert.equal(bareOnly.status, 1);
  assert.match(bareOnly.stdout, /^Start: claude-sonnet-5-5 medium in the bare arm only\. 2 cases, 2 runs per arm, /m);
  assert.doesNotMatch(bareOnly.stdout, /bossy lead:/);
  assert.match(bareOnly.stdout, /^a\s+no runs\s+no runs\s+no runs\s+no runs\s+1 of 2\s+no runs\s+no runs$/m);
  assert.match(bareOnly.stdout, /^no bossy runs in these files: pair them with a bossy usage\.json$/m);
  assert.doesNotMatch(bareOnly.stdout, /a: no bossy runs/);
  const bossyOnly = report([usage(pair('a', [], [{ cost: 1 }]))]);
  assert.match(bossyOnly.stdout, /^Start: claude-opus-5-5 high in the bossy arm only\. bossy lead: claude-sonnet-5-5\. 1 cases, 1 runs per arm, /m);
  assert.match(bossyOnly.stdout, /^no bare runs in these files: pair them with a bare usage\.json$/m);
});

test('--markdown writes the header above a GitHub table', () => {
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.5 }]))], ['--markdown', target]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RESULTS\.md/);
  const text = fs.readFileSync(target, 'utf8');
  const lines = text.split('\n');
  assert.match(lines[0], /^Start: claude-opus-5-5 high in both arms\./);
  assert.match(text, /^\| Case \| Tokens saved \| Senior tokens saved \| Time saved \| Cost saved \| Passes bare \| Passes bossy \| Largest worker reply \|$/m);
  assert.match(text, /^\|( ?-+ ?\|){8}$/m);
  assert.match(text, /^\| small-rename \| 0% saved \| 0% saved \| 0% saved \| 50% saved \| 1 of 1 \| 1 of 1 \| 0 \|$/m);
  assert.match(text, /^\| pooled \|/m);
});

test('no argument and an unreadable file fail with a message', () => {
  const none = spawnSync(process.execPath, [SCRIPT, 'report'], { encoding: 'utf8' });
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, /usage: node scripts\/bench\.mjs report/);
  const missing = spawnSync(process.execPath, [SCRIPT, 'report', path.join(tempDir('report-'), 'nope.json')], { encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /nope\.json/);
});

test('a usage file with no runs fails instead of printing MET', () => {
  const result = report(['{}']);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /^MET$/m);
});

const RATIO_RUNS = [
  ...[1, 3, 2].map((cost) => run('a', 'bare', { cost, total: 1000, output: [100, 300, 200][cost - 1], turns: 10 })),
  run('a-orchestrate', 'bossy', { cost: 1, total: 500, output: 100, turns: 5 }),
  run('b', 'bare', { cost: 4, total: 1000, output: 400, turns: 10 }),
  run('b', 'bare', { cost: 4, total: 1000, output: 400, turns: 10 }),
  run('b-orchestrate', 'bossy', { cost: 1, total: 250, output: 400, turns: 5 }),
  run('b-orchestrate', 'bossy', { cost: 1, total: 250, output: 400, turns: 15 })
];

test('the ratio block shows per case the medians and bossy/bare ratio, and the geometric mean with a seeded bootstrap interval', () => {
  const result = report([usage(RATIO_RUNS)]);
  const block = result.stdout.slice(result.stdout.indexOf('Median of runs per case'));
  assert.match(block, /^a\s+2 \/ 1 = 0\.50x\s+1000 \/ 500 = 0\.50x\s+200 \/ 100 = 0\.50x\s+10 \/ 5 = 0\.50x\s+100 \/ 100 = 1\.00x$/m);
  assert.match(block, /^b\s+4 \/ 1 = 0\.25x\s+1000 \/ 250 = 0\.25x\s+400 \/ 400 = 1\.00x\s+10 \/ 10 = 1\.00x\s+100 \/ 100 = 1\.00x$/m);
  assert.match(block, /^geometric mean\s+0\.35x \[0\.25, 0\.50\] n=2\s+0\.35x \[0\.25, 0\.50\] n=2\s+0\.71x \[0\.50, 1\.00\] n=2\s+0\.71x \[0\.50, 1\.00\] n=2\s+1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.equal(report([usage(RATIO_RUNS)]).stdout, result.stdout);
  assert.match(result.stdout, /^pooled\s/m);
});

test('--markdown also writes the ratio block, and a run with no data shows no data in it', () => {
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  const broken = RATIO_RUNS.map((entry) => (entry.case === 'b' ? { ...entry, costUsd: undefined } : entry));
  report([usage(broken)], ['--markdown', target]);
  const text = fs.readFileSync(target, 'utf8');
  assert.match(text, /^\| Case \| Cost \| Total tokens \| Output tokens \| Turns \| Time \|$/m);
  assert.match(text, /^\| b \| no data \| 1000 \/ 250 = 0\.25x \|/m);
  assert.match(text, /^\| geometric mean \| 0\.50x \[0\.50, 0\.50\] n=1 \|/m);
});

test('start per arm: the header names each arm when the files start differently and says both arms when they match', () => {
  const bareFile = usage(pair('small-rename', [{ cost: 1 }], []), { ...META, startModel: 'claude-sonnet-5-5', effort: 'medium' });
  const bossyFile = usage(pair('small-rename', [], [{ cost: 0.5 }]));
  const differs = report([bareFile, bossyFile]);
  assert.match(differs.stdout, /^Start: bare claude-sonnet-5-5 medium, bossy claude-opus-5-5 high\. bossy lead: claude-sonnet-5-5\. 1 cases, 1 runs per arm, /m);
  assert.doesNotMatch(differs.stdout, /in both arms/);
  const same = report([usage(pair('small-rename', [{ cost: 1 }], [])), bossyFile]);
  assert.match(same.stdout, /^Start: claude-opus-5-5 high in both arms\. bossy lead:/m);
});

test('cost per passing run: each arm total cost over its passing runs, in percent, under the table and in the markdown file', () => {
  const less = report([usage(pair('small-rename', [{ cost: 1 }, { cost: 1 }], [{ cost: 0.6 }, { cost: 0.6 }, { cost: 0.6, passed: false }]))]);
  assert.match(less.stdout, /^Cost per passing run: bossy 10% less than bare$/m);
  assert.ok(less.stdout.indexOf('pooled') < less.stdout.indexOf('Cost per passing run'));
  assert.doesNotMatch(less.stdout, /\$/);
  const more = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 1.5 }]))]);
  assert.match(more.stdout, /^Cost per passing run: bossy 50% more than bare$/m);
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.6 }]))], ['--markdown', target]);
  assert.match(fs.readFileSync(target, 'utf8'), /^Cost per passing run: bossy 40% less than bare$/m);
  const missing = report([usage(pair('small-rename', [{ cost: 1 }, { cost: 1 }], [{ cost: 0.6 }, { cost: null }]))]);
  assert.match(missing.stdout, /^Cost per passing run: no data$/m);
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

test('each run sets BOSSY_ROUTE_MEMORY to route-memory.jsonl in its own output dir, over an inherited value', () => {
  const setup = project();
  const inherited = path.join(setup.root, 'real-outcomes.jsonl');
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1'], undefined, 0, { BOSSY_ROUTE_MEMORY: inherited });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const output = call.args[call.args.indexOf('--output-dir') + 1];
  assert.equal(call.routeMemory, path.join(output, 'route-memory.jsonl'));
});

test('the header names each arm\'s runs per case when bossy pooled more runs than bare', () => {
  const result = report([usage(pair('a', [{ cost: 1 }], [{ cost: 0.5 }, { cost: 0.5 }]))]);
  assert.match(result.stdout, /^Start: .* 1 cases, bare 1, bossy 2 runs per case, /m);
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

test('report refuses to pool runs whose case hashes differ, names the cases and prints no table', () => {
  const hashed = (hashes) => usage(pair('a', [{}], [{}]).concat(pair('b', [{}], [{}])), { ...META, caseHashes: hashes });
  const result = report([
    hashed({ a: 'aaaa', 'a-orchestrate': 'a2', b: 'bbbb', 'b-orchestrate': 'b2' }),
    hashed({ a: 'aaaa', 'a-orchestrate': 'a3', b: 'bb99', 'b-orchestrate': 'b2' })
  ]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /case hashes differ/);
  assert.match(result.stderr, /\ba-orchestrate\b/);
  assert.match(result.stderr, /\bb\b/);
  assert.doesNotMatch(result.stderr, /^a$/m);
  assert.equal(result.stdout, '');
});

test('report pools runs with equal hashes and shows runs without a hash as unknown', () => {
  const same = report([
    usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } }),
    usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } })
  ]);
  assert.equal(same.status, 0, same.stderr);
  assert.doesNotMatch(same.stdout, /unknown/);
  const legacy = report([usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } }), usage(pair('a', [{}], [{ cost: 0.5 }]))]);
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.match(legacy.stdout, /^Case versions unknown \(no hash in the usage file\): a, a-orchestrate$/m);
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

const passiveFiles = (bare, passive, hashes = { a: 'aaaa' }) => [
  usage(bare.map((options) => run('a', 'bare', options)), { ...META, caseHashes: hashes }),
  usage(passive.map((options) => run('a', 'passive', options)), { ...META, caseHashes: { a: 'aaaa' } })
];

test('report pairs a passive usage.json with a saved bare one by case name and gates on passes, not on cost', () => {
  const result = report(passiveFiles([{ cost: 1 }, { cost: 1 }], [{ cost: 1.1 }, { cost: 1.1 }]));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Start: claude-opus-5-5 high in both arms\. 1 cases, 2 runs per arm, /m);
  assert.doesNotMatch(result.stdout, /bossy/);
  assert.match(result.stdout, /^Case\s.*Passes bare\s+Passes passive\s/m);
  assert.match(result.stdout, /^a\s.*10% more\s+2 of 2\s+2 of 2/m);
  assert.match(result.stdout, /^Cost per passing run: passive 10% more than bare$/m);
  assert.match(result.stdout, /^MET$/m);
  const lost = report(passiveFiles([{}, {}], [{}, { passed: false }]));
  assert.equal(lost.status, 1);
  assert.match(lost.stdout, /^a: passive passes 1 of 2 against 2 of 2 bare$/m);
});

test('report refuses a passive and bare pair whose case hashes differ, and leaves out bossy runs when passive runs are present', () => {
  const differ = report(passiveFiles([{}], [{}], { a: 'a999' }));
  assert.equal(differ.status, 2);
  assert.match(differ.stderr, /case hashes differ.*\ba\b/);
  const mixed = report([usage(pair('a', [{ cost: 1 }], [{ cost: 0.1 }])), usage([run('a', 'passive', { cost: 1.2 })])]);
  assert.equal(mixed.status, 0, mixed.stdout + mixed.stderr);
  assert.match(mixed.stdout, /^a\s.*20% more\s+1 of 1\s+1 of 1/m);
  assert.doesNotMatch(mixed.stdout, /bossy/);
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

test('report sets a bare-passive file against a bossy file: the bare runs against the bossy runs, the passive runs left out', () => {
  const result = report([usage([run('a', 'bare', { cost: 1 }), run('a', 'passive', { cost: 1.2 })]), usage([run('a-orchestrate', 'bossy', { cost: 0.5 })])]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Case\s.*Passes bare\s+Passes bossy\s/m);
  assert.match(result.stdout, /^Cost per passing run: bossy 50% less than bare$/m);
  assert.doesNotMatch(result.stdout, /passive/);
});

function compare(base, candidate, extra = []) {
  const root = tempDir('compare-');
  const sideFiles = (texts, prefix) => texts.map((text, index) => [`${prefix}-${index}.json`, text]);
  const all = [...sideFiles(base, 'base'), ...sideFiles(candidate, 'candidate')];
  writeFiles(root, Object.fromEntries(all));
  const paths = (prefix, texts) => texts.map((_, index) => path.join(root, `${prefix}-${index}.json`));
  return spawnSync(process.execPath, [SCRIPT, 'compare', '--base', ...paths('base', base), '--candidate', ...paths('candidate', candidate), ...extra], { encoding: 'utf8' });
}

const bossyRuns = (name, options) => options.map((entry) => run(`${name}-orchestrate`, 'bossy', entry));
const side = (cases) => usage(Object.entries(cases).flatMap(([name, options]) => bossyRuns(name, options)));
const times = (count, options) => Array.from({ length: count }, () => options);
const verdictOf = (result) => result.stdout.trim().split('\n').at(-1);

test('compare: BEATS by the interval when every case is cheaper per passing run, and a case with no base pass is left out of the ratio by name', () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries([...names.map((name) => [name, times(3, { cost: 1 })]), ['e', times(3, { cost: 1, passed: false })]]);
  const candidate = Object.fromEntries([...names.map((name) => [name, times(3, { cost: 0.5 })]), ['e', times(3, { cost: 1 })]]);
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(verdictOf(result), 'VERDICT: BEATS');
  assert.match(result.stdout, /^Cost per passing run, candidate \/ base: 0\.50x \[0\.50, 0\.50\] n=4/m);
  assert.match(result.stdout, /^Left out of the cost per passing run ratio \(no pass on a side\): e-orchestrate$/m);
  assert.match(result.stdout, /^a-orchestrate\s+3 of 3\s+3 of 3/m);
});

test('compare: BEATS by the sign test alone when the interval still holds 1', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name) => [name, times(3, { cost: name === 'j' ? 5 : 0.97 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /candidate wins 9, base wins 1, 10 decisive cases, p = 0\.0215/);
  assert.equal(verdictOf(result), 'VERDICT: BEATS');
  const ratio = result.stdout.match(/^Cost per passing run, candidate \/ base: [\d.]+x \[([\d.]+), ([\d.]+)\]/m);
  assert.ok(Number(ratio[1]) < 1 && Number(ratio[2]) > 1, ratio[0]);
});

test('compare: NOT WORSE when the cases split evenly and no case passes in a smaller share', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name, index) => [name, times(3, { cost: index < 3 ? 0.8 : 1.25 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(verdictOf(result), 'VERDICT: NOT WORSE');
});

const sharePair = () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = { ...base, a: [{ cost: 1 }, { cost: 1 }, { cost: 1, passed: false }] };
  return [[side(base)], [side(candidate)]];
};

test('compare: WORSE by a smaller share names the case and shows worse in its row', () => {
  const result = compare(...sharePair());
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^a-orchestrate\s+3 of 3\s+2 of 3.*\bworse$/m);
  assert.equal(verdictOf(result), 'VERDICT: WORSE (worse cases: a-orchestrate)');
});

test('compare: WORSE by an interval wholly above 1 says the interval decided', () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name) => [name, times(3, { cost: 2 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(verdictOf(result), /^VERDICT: WORSE \(.*interval/);
});

test('compare: exit 2 when case hashes differ within or across the sides', () => {
  const rows = [...bossyRuns('a', [{}]), ...bossyRuns('b', [{}])];
  const hashed = (hashes) => usage(rows, { ...META, caseHashes: hashes });
  const across = compare([hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' })], [hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b2' })]);
  assert.equal(across.status, 2);
  assert.match(across.stderr, /case hashes differ.*b-orchestrate/);
  assert.equal(across.stdout, '');
  const within = compare([hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' }), hashed({ 'a-orchestrate': 'a9', 'b-orchestrate': 'b1' })], [hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' })]);
  assert.equal(within.status, 2);
  assert.match(within.stderr, /case hashes differ.*a-orchestrate/);
});

test('compare: exit 2 when one side lacks a case the other has', () => {
  const result = compare([side({ a: [{}], b: [{}] })], [side({ a: [{}] })]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /b-orchestrate/);
  assert.equal(result.stdout, '');
});

test('compare: a worse case named in --cleared no longer decides and prints cleared, and a name that is no case is exit 2', () => {
  const plain = compare(...sharePair());
  assert.equal(verdictOf(plain), 'VERDICT: WORSE (worse cases: a-orchestrate)');
  const cleared = compare(...sharePair(), ['--cleared', 'a-orchestrate']);
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.match(cleared.stdout, /^a-orchestrate\s+3 of 3\s+2 of 3.*\bcleared$/m);
  assert.equal(verdictOf(cleared), 'VERDICT: NOT WORSE');
  const bad = compare(...sharePair(), ['--cleared', 'nope']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /nope/);
});

test('compare: the same file on both sides is NOT WORSE with a ratio of 1', () => {
  const file = side({ a: times(3, { cost: 1 }), b: times(3, { cost: 2 }), c: times(3, { cost: 0.5 }) });
  const result = compare([file], [file]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Cost per passing run, candidate \/ base: 1\.00x \[1\.00, 1\.00\] n=3/m);
  assert.match(result.stdout, /^Cost per run, candidate \/ base: 1\.00x \[1\.00, 1\.00\] n=3/m);
  assert.equal(verdictOf(result), 'VERDICT: NOT WORSE');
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

test('every eval finds the bossy command, which claude plugin eval leaves off the PATH', () => {
  for (const [setup, args] of [[project(), ['--arm', 'bossy']], [interleavedProject(), ['--arm', 'interleaved', '--case', 'fastapi-a']]]) {
    const claudeDir = tempDir('claude-bin-');
    fs.cpSync(setup.bin, claudeDir, { recursive: true });
    bench(setup, ['--yes', '--runs', '1', ...args], undefined, 0, { FAKE_INTERLEAVED: '1', PATH: `${claudeDir}${path.delimiter}${process.env.PATH}` });
    for (const call of calls(setup)) assert.equal(call.pathFirst, path.join(call.cwd, 'bin'), args.join(' '));
  }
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

const DELEGATE = ['fastapi-a', 'fastapi-b', 'fastapi-c'];
const delegatePrompt = (tags) => `---\ndescription: "case"\nmax_turns: 30\ntags: [${tags}]\nallowed_tools: [Read, Glob, Grep, Edit, Write, Bash]\n---\n\nDo the task.\n`;

function interleavedProject() {
  const setup = project();
  const files = { 'evals-cost/repos/repo.tar.gz': 'tar\n', 'evals-cost/small-rename/prompt.md': delegatePrompt('cost, bare') };
  for (const [index, name] of DELEGATE.entries()) {
    for (const folder of [name, `${name}-orchestrate`]) {
      files[`evals-cost/${folder}/case.yaml`] = `schema_version: "1.1"\nname: ${folder}\n`;
      files[`evals-cost/${folder}/scaffold.sh`] = 'echo x\n'.repeat(10 * (index + 1));
    }
    files[`evals-cost/${name}/prompt.md`] = delegatePrompt('cost, bare, delegate');
    files[`evals-cost/${name}-orchestrate/prompt.md`] = '---\ndescription: "case"\ntags: [cost, delegate]\n---\n\n/bossy:orchestrate Do the task.\n';
  }
  files['evals-cost/small-rename-orchestrate/scaffold.sh'] = 'echo x\n'.repeat(20);
  files['evals-cost/data/20260101T000000Z-opus.json'] = JSON.stringify({ meta: { startModel: 'claude-opus-5-5' }, runs: [{ case: 'fastapi-a', arm: 'bare', costUsd: 0.2 }, { case: 'fastapi-a-orchestrate', arm: 'bossy', costUsd: 0.4 }] });
  files['evals-cost/data/20260102T000000Z-opus.json'] = JSON.stringify({ meta: { startModel: 'claude-opus-5-5' }, runs: [{ case: 'small-rename-orchestrate', arm: 'bossy', costUsd: 0.5 }, { case: 'small-rename', arm: 'bare', costUsd: 0.1 }] });
  writeFiles(setup.root, files);
  return setup;
}

const calls = (setup) => fs.readFileSync(`${setup.log}l`, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const armOf = (call) => (call.args.includes('--ablation') ? 'bossy' : call.args[call.args.indexOf('--eval-dir') + 1]);

test('--help names the interleaved and leads arms', () => {
  assert.match(bench(project(), ['--help']).stderr, /interleaved\|leads\]/);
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

const interleavedUsage = (setup) => {
  const made = calls(setup);
  const output = path.dirname(made[0].args[made[0].args.indexOf('--output-dir') + 1]);
  return JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8'));
};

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

test('each run in usage.json holds the lines added and removed since the scaffold commit', () => {
  const setup = project();
  const result = bench(setup, ['--yes', '--case', 'small-rename*'], undefined, 0, { FAKE_WORKSPACE: '1' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const call = JSON.parse(fs.readFileSync(setup.log, 'utf8'));
  const { runs } = JSON.parse(fs.readFileSync(path.join(call.args[call.args.indexOf('--output-dir') + 1], 'usage.json'), 'utf8'));
  assert.deepEqual(runs.map(({ linesAdded, linesRemoved }) => [linesAdded, linesRemoved]), [[2, 1], [2, 1]]);
});

test('report shows the median lines added and removed per case and arm, and n/a where a usage file lacks them', () => {
  const lines = (linesAdded, linesRemoved) => ({ linesAdded, linesRemoved });
  const bossy = pair('small-rename', [], [{}, {}, {}]).map((entry, index) => ({ ...entry, ...lines([1, 9, 4][index], [0, 2, 8][index]) }));
  const result = report([usage(pair('small-rename', [{}, {}, {}], [])), usage(bossy)]);
  assert.match(result.stdout, /^Case\s+Lines bare\s+Lines bossy\nsmall-rename\s+n\/a\s+\+4 -2$/m);
});

const LEADS_PRICES = 'evals-cost/data/20261212T215222Z-claude-opus-5-5-interleaved.json';
const LEAD_COSTS = { 'bossy claude-opus-5-5 medium': 0.4, 'bossy claude-sonnet-5-5 medium': 0.25, 'claude-opus-5-5 medium': 0.5, 'claude-sonnet-5-5 medium': 0.32 };

function leadsProject() {
  const setup = interleavedProject();
  const priced = DELEGATE.flatMap((name) => [{ case: name, arm: 'bare', costUsd: 0.1 }, { case: `${name}-orchestrate`, arm: 'bossy', costUsd: 0.2 }]);
  writeFiles(setup.root, { [LEADS_PRICES]: JSON.stringify({ meta: { arm: 'interleaved', startModel: 'claude-opus-5-5' }, runs: priced }) });
  return setup;
}

function leadTraces() {
  const lines = (...events) => events.map((event) => JSON.stringify(event)).join('\n');
  const init = { type: 'system', subtype: 'init', model: 'claude-opus-5-5' };
  const says = (model, parent, content = []) => ({ type: 'assistant', message: { model, content }, parent_tool_use_id: parent });
  const result = (modelUsage) => ({ type: 'result', subtype: 'success', modelUsage });
  const root = tempDir('traces-');
  writeFiles(root, {
    'bare.jsonl': lines(init, says('claude-opus-5-5', null), result({ 'claude-opus-5-5': { outputTokens: 900 } })),
    'bossy.jsonl': lines(init, says('claude-sonnet-5-5', null, [{ type: 'tool_use', id: 'a1', name: 'Agent', input: {} }]), says('claude-opus-5-5', 'a1'), result({ 'claude-opus-5-5': { outputTokens: 700 }, 'claude-sonnet-5-5': { outputTokens: 90 } }))
  });
  return root;
}

const leadsEnv = (extra = {}) => ({ FAKE_INTERLEAVED: '1', FAKE_FIXTURES: leadTraces(), FAKE_COSTS: JSON.stringify(LEAD_COSTS), ...extra });
const flagOf = (call, flag) => call.args[call.args.indexOf(flag) + 1];

test('--arm leads --dry-run lists the delegate cases in four arms, the caps and an estimate with its assumptions, and runs nothing', () => {
  const setup = leadsProject();
  const plan = bench(setup, ['run', '--arm', 'leads', '--dry-run']);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /^Cases tagged delegate in evals-cost: fastapi-a, fastapi-b, fastapi-c$/m);
  assert.match(plan.stdout, /^3 tasks x 4 arms x 3 runs = 36 runs: 9 bossy, 9 bossy-sonnet, 9 opus-medium, 9 sonnet-medium$/m);
  assert.match(plan.stdout, /--max-cost-usd 10 /);
  assert.match(plan.stdout, /--max-minutes 30 /);
  assert.match(plan.stdout, /; the arms of each case and run start together$/m);
  assert.doesNotMatch(plan.stdout, /opus-xhigh/);
  assert.match(plan.stdout, /^Assumption: opus-medium, sonnet-medium are priced at the bare cost of the case in \S+-interleaved\.json$/m);
  assert.match(plan.stdout, /estimated \$5\.40 at list prices/);
  assert.equal(fs.existsSync(setup.log), false);
});

test('--arm leads --yes starts the four arms of each case together on their own model and effort, and reports lead and worker models and the cost ratios', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '2', '--case', 'fastapi-a,fastapi-b'], undefined, 0, leadsEnv({ CLAUDE_CODE_EFFORT_LEVEL: 'max' }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const made = calls(setup);
  assert.equal(made.length, 16);
  const bossy = made.filter((call) => armOf(call) === 'bossy');
  assert.equal(bossy.length, 8);
  assert.deepEqual(bossy.map((call) => `${flagOf(call, '--model')} ${call.effort}`).sort(), [...Array(4).fill('claude-opus-5-5 medium'), ...Array(4).fill('claude-sonnet-5-5 medium')]);
  for (const call of bossy) {
    assert.equal(call.args[2], '.');
    assert.equal(flagOf(call, '--eval-dir'), 'evals-cost');
    assert.match(flagOf(call, '--case'), /^fastapi-[ab]-orchestrate$/);
  }
  const bare = made.filter((call) => armOf(call) !== 'bossy');
  assert.deepEqual(bare.map((call) => `${flagOf(call, '--model')} ${call.effort}`).sort(), [...Array(4).fill('claude-opus-5-5 medium'), ...Array(4).fill('claude-sonnet-5-5 medium')]);
  assert.equal(new Set(bare.map((call) => call.args[2])).size, 1);
  for (const call of bare) {
    assert.equal(flagOf(call, '--eval-dir'), 'bare');
    assert.equal(call.prompt, delegatePrompt('cost, bare, delegate'));
  }
  assert.match(result.stdout, /^run 1 fastapi-a: bossy, bossy-sonnet, opus-medium, sonnet-medium$/m);
  assert.match(result.stdout, /^run 1 fastapi-b: bossy-sonnet, opus-medium, sonnet-medium, bossy$/m);
  const usage = interleavedUsage(setup);
  assert.equal(usage.meta.arm, 'leads');
  assert.equal(usage.meta.startModel, undefined);
  assert.match(result.stdout, /^Case\s+Arm\s+Passed\s+Cost\s+Output tokens\s+Time\s+Agent calls\s+Lead models\s+Worker models\s+Hand-off$/m);
  assert.match(result.stdout, /^fastapi-a\s+bossy\s+2 of 2\s+0\.4000\s+790\s+30s\s+2\s+claude-sonnet-5-5\s+claude-opus-5-5\s+0 fails -> none, 0 fails -> none$/m);
  assert.match(result.stdout, /^fastapi-a\s+sonnet-medium\s+2 of 2\s+0\.3200\s+900\s+30s\s+0\s+claude-opus-5-5\s+none\s+0 fails -> none, 0 fails -> none$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium cost: 0\.80x \[0\.80, 0\.80\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium cost: 1\.25x \[1\.25, 1\.25\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ bossy-sonnet cost: 1\.60x \[1\.60, 1\.60\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium output tokens: 0\.88x \[0\.88, 0\.88\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ opus-medium time: 1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium output tokens: 0\.88x \[0\.88, 0\.88\] n=2$/m);
  assert.match(result.stdout, /^bossy \/ sonnet-medium time: 1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.match(result.stdout, /^COMPLETE$/m);
});

for (const [fixture, handOff] of [
  ['direct-escalated.jsonl', '2 fails -> opus'],
  ['direct-piped.jsonl', '2 fails -> opus'],
  ['direct-stuck.jsonl', '3 fails -> none'],
  ['direct.jsonl', '0 fails -> none']
]) {
  test(`--arm leads reports ${handOff} in the Hand-off column for the bossy trace ${fixture}`, () => {
    const setup = leadsProject();
    const traces = leadTraces();
    fs.copyFileSync(path.join(FIXTURES, fixture), path.join(traces, 'bossy.jsonl'));
    const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--case', 'fastapi-a'], undefined, 0, leadsEnv({ FAKE_FIXTURES: traces }));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(interleavedUsage(setup).runs.find((entry) => entry.arm === 'bossy').handOff, handOff);
    assert.match(result.stdout, new RegExp(`^fastapi-a\\s+bossy\\s.*\\s${handOff}$`, 'm'));
  });
}

test('--arm leads that loses an eval or reaches the cost cap is INCOMPLETE, exits 1 and names the missing case and arm', () => {
  const broken = leadsProject();
  const lost = bench(broken, ['--yes', '--arm', 'leads', '--runs', '1'], undefined, 0, leadsEnv({ FAKE_NO_AGGREGATE: 'fastapi-b' }));
  assert.equal(lost.status, 1, lost.stdout + lost.stderr);
  assert.equal(calls(broken).length, 8);
  assert.match(lost.stdout, /^INCOMPLETE$/m);
  assert.match(lost.stdout, /^fastapi-b: 0 of 1 opus-medium runs$/m);
  assert.match(lost.stdout, /fastapi-b exited 0 and wrote no \S+aggregate-result\.json/);
  const capped = leadsProject();
  const stopped = bench(capped, ['--yes', '--arm', 'leads', '--runs', '2', '--max-cost-usd', '2'], undefined, 0, leadsEnv());
  assert.equal(stopped.status, 1, stopped.stdout + stopped.stderr);
  assert.equal(calls(capped).length, 4);
  assert.match(stopped.stdout, /cost cap stopped the run/);
});

test('--arm leads --jobs 8 runs two cases at once, each with its four arms', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--jobs', '8', '--case', 'fastapi-a,fastapi-b,fastapi-c'], undefined, 0, leadsEnv({ FAKE_SLEEP_MS: '400' }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const made = calls(setup).sort((a, b) => a.started - b.started);
  assert.equal(made.length, 12);
  const caseOf = (call) => flagOf(call, '--case').replace(/-orchestrate$/, '');
  const firstEight = made.slice(0, 8);
  assert.deepEqual([...new Set(firstEight.map(caseOf))].sort(), ['fastapi-a', 'fastapi-b']);
  assert.ok(Math.max(...firstEight.map((call) => call.started)) < Math.min(...firstEight.map((call) => call.finished)), 'two cases run at once');
  assert.ok(Math.min(...made.slice(8).map((call) => call.started)) >= Math.max(...firstEight.map((call) => call.finished)), 'the third case waits for the first two');
  assert.deepEqual(made.slice(8).map(caseOf), Array(4).fill('fastapi-c'));
});

test('--arm leads --jobs 8 keeps the finished case of a batch when the other case loses an eval', () => {
  const setup = leadsProject();
  const result = bench(setup, ['--yes', '--arm', 'leads', '--runs', '1', '--jobs', '8', '--case', 'fastapi-a,fastapi-b'], undefined, 0, leadsEnv({ FAKE_NO_AGGREGATE: 'fastapi-b' }));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /fastapi-b exited 0 and wrote no \S+aggregate-result\.json/);
  const kept = interleavedUsage(setup).runs.map((entry) => `${entry.case} ${entry.arm}`).sort();
  assert.deepEqual(kept, ['fastapi-a opus-medium', 'fastapi-a sonnet-medium', 'fastapi-a-orchestrate bossy', 'fastapi-a-orchestrate bossy-sonnet']);
});

const STORED_LEAD_ARMS = {
  bossy: { model: 'claude-opus-5-5', effort: null },
  'opus-xhigh': { model: 'claude-opus-5-5', effort: 'xhigh' },
  'opus-medium': { model: 'claude-opus-5-5', effort: 'medium' },
  'sonnet-medium': { model: 'claude-sonnet-5-5', effort: 'medium' }
};

test('report reads a stored leads file with its own four arms, writes its ratios as markdown and is INCOMPLETE when a case lacks an arm', () => {
  const meta = { arm: 'leads', runs: 1, date: '2026-12-13', claudeVersion: '9.9.9', cases: ['fastapi-a', 'fastapi-a-orchestrate'], leadArms: STORED_LEAD_ARMS };
  const own = (arm, cost) => ({ ...run(arm === 'bossy' ? 'fastapi-a-orchestrate' : 'fastapi-a', arm, { cost }), agentCalls: 0, leadModels: ['claude-sonnet-5-5'], workerModels: [] });
  const runs = [own('bossy', 0.4), own('opus-xhigh', 0.8), own('opus-medium', 0.5), own('sonnet-medium', 0.32)];
  const markdown = path.join(tempDir('markdown-'), 'RESULTS.md');
  const whole = report([usage(runs, meta)], ['--markdown', markdown]);
  assert.equal(whole.status, 0, whole.stdout + whole.stderr);
  const written = fs.readFileSync(markdown, 'utf8');
  assert.match(written, /^Start: .*opus-xhigh on claude-opus-5-5 at xhigh, /m);
  assert.match(written, /^\| fastapi-a \| opus-xhigh \| 1 of 1 \|/m);
  assert.match(written, /^- bossy \/ opus-xhigh cost: 0\.50x \[0\.50, 0\.50\] n=1$/m);
  assert.match(written, /^COMPLETE$/m);
  const partial = report([usage(runs.slice(0, 3), meta)]);
  assert.equal(partial.status, 1, partial.stdout);
  assert.match(partial.stdout, /^bossy \/ sonnet-medium cost: no data$/m);
  assert.match(partial.stdout, /^fastapi-a: 0 of 1 sonnet-medium runs$/m);
});

const REGRADE_SCAFFOLD = `#!/usr/bin/env bash
set -euo pipefail
git init -q
printf 'export const total = 1;\\n' > cart.js
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m scaffold
`;
const CART_DIFF = `diff --git a/cart.js b/cart.js
--- a/cart.js
+++ b/cart.js
@@ -1 +1 @@
-export const total = 1;
+export const total = 2;
`;

function regradeSetup({ graders = {}, traces } = {}) {
  const root = tempDir('regrade-');
  const grader = (target, pattern, match = '') => `---\ntype: regex\ntarget: ${target}\npattern: ${pattern}\n${match}---\n`;
  writeFiles(root, {
    'evals-cost/cart/case.yaml': 'schema_version: "1.1"\nname: cart\n',
    'evals-cost/cart/scaffold.sh': REGRADE_SCAFFOLD,
    'evals-cost/cart/graders/total-two.md': grader('{ source: file, path: cart.js }', "'total = 2'"),
    'evals-cost/cart/graders/no-one.md': grader('{ source: file, path: cart.js }', "'total = 1'", 'match: not_contains\n'),
    'evals-cost/cart/graders/tests-ran.md': grader('trace', "'\"fail 0'''"),
    ...graders
  });
  const runs = [
    run('cart', 'bare', { passed: true }),
    run('cart', 'passive', { passed: false }),
    run('cart', 'bare', { passed: false }),
    run('cart', 'bare', { passed: false })
  ];
  const source = path.join(root, 'results', '20261210T225609Z-claude-opus-5-5-high');
  writeFiles(source, {
    'usage.json': usage(runs, { ...META, jobs: 6, claudeVersion: '2.1.345', cases: ['cart'], caseHashes: { cart: 'old' } }),
    ...(traces ?? {
      'traces/cart-2.jsonl': '{"text":"fail 0\'"}\n',
      'traces/cart-2.diff': CART_DIFF,
      'traces/cart-3.jsonl': '{"text":"fail 0\'"}\n',
      'traces/cart-3.diff': CART_DIFF,
      'traces/cart-4.jsonl': '{"text":"fail 1"}\n',
      'traces/cart-4.diff': CART_DIFF
    })
  });
  const out = path.join(root, 'regraded.json');
  const result = spawnSync(process.execPath, [SCRIPT, 'regrade', source, '--out', out], { cwd: root, encoding: 'utf8' });
  return { root, out, result };
}

test('regrade keeps the bare runs, regrades each failed one on its diff and trace with the current regex graders, and sets current case hashes', () => {
  const { out, result } = regradeSetup();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const { meta, runs } = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.deepEqual(runs.map((entry) => [entry.arm, entry.passed]), [['bare', true], ['bare', true], ['bare', false]]);
  assert.equal(meta.claudeVersion, '2.1.345');
  assert.equal(meta.jobs, 6);
  assert.equal(meta.regradedFrom, '20261210T225609Z-claude-opus-5-5-high');
  assert.match(meta.caseHashes.cart, /^[0-9a-f]{16}$/);
});

test('regrade fails when the failed runs per case do not match the trace files', () => {
  const { result } = regradeSetup({ traces: { 'traces/cart-2.jsonl': '{}\n', 'traces/cart-2.diff': CART_DIFF, 'traces/cart-4.jsonl': '{}\n', 'traces/cart-4.diff': CART_DIFF } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /cart-3/);
});

test('regrade fails on a grader that is not regex', () => {
  const { result } = regradeSetup({ graders: { 'evals-cost/cart/graders/judge.md': '---\ntype: llm\n---\n' } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /judge\.md/);
});
