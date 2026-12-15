import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { route } from '../scripts/lib/route-rules.mjs';
import { LADDER } from '../scripts/lib/route-table.mjs';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';
import { runScenario, SCENARIOS } from './route-scenarios.mjs';

const TODAY = '2026-12-14';
const DAY = 86400000;
const RISKY = ['security', 'data'];
const FAILED = (count) => Array.from({ length: count }, () => 'failed');
const resultOf = (traits, outcomes = [], domain = 'backend') => route({ domain, traits }, outcomes, TODAY);
const pairOf = (traits, outcomes = [], domain = 'backend') => {
  const { model, effort } = resultOf(traits, outcomes, domain);
  return `${model}/${effort}`;
};
const daysAgo = (days) => new Date(Date.parse(TODAY) - days * DAY).toISOString().slice(0, 10);
const entries = (count, pair, outcome, more = {}) => Array.from({ length: count }, () => ({ date: daysAgo(1), rule: 'R5', model: pair.split('/')[0], effort: pair.split('/')[1], outcome, proof: 'full', ...more }));

test('R1 the judgment trait picks opus whatever else is easy', () => {
  const result = resultOf(['judgment', 'mechanical']);
  assert.equal(result.rule, 'R1');
  assert.equal(`${result.model}/${result.effort}`, 'opus/medium');
});

test('R2 a risky domain picks opus; a mechanical, proven, known-cause edit there takes R6 (Decision 15)', () => {
  for (const domain of RISKY) {
    assert.equal(resultOf([], [], domain).rule, 'R2');
    assert.equal(resultOf(['mechanical', 'no-proof'], [], domain).rule, 'R2');
    assert.equal(resultOf(['mechanical', 'unknown-cause'], [], domain).rule, 'R2');
    assert.equal(resultOf(['mechanical'], [], domain).rule, 'R6');
    assert.equal(resultOf(['mechanical'], [], domain).model, 'opus');
  }
});

test('R3 unknown cause without a full proof picks opus; with only one of the two it does not', () => {
  assert.equal(resultOf(['unknown-cause', 'no-proof']).rule, 'R3');
  assert.equal(resultOf(['unknown-cause']).rule, 'R5');
  assert.equal(resultOf(['no-proof']).rule, 'R5');
});

test('R4 needs mechanical, a full proof and a known cause', () => {
  assert.equal(resultOf(['mechanical']).rule, 'R4');
  assert.equal(resultOf(['mechanical', 'no-proof']).rule, 'R5');
  assert.equal(resultOf(['mechanical', 'unknown-cause']).rule, 'R5');
});

test('R5 takes the rest and names its rule in the reason', () => {
  const result = resultOf([]);
  assert.equal(result.rule, 'R5');
  assert.match(result.reason, /^R5 /);
});

test('effort points: size, coupling and each earlier fail each add one', () => {
  assert.equal(pairOf(['big']), 'sonnet/medium');
  assert.equal(pairOf([]), 'sonnet/low');
  assert.equal(pairOf(['coupled']), 'sonnet/medium');
  assert.equal(pairOf(FAILED(1)), 'sonnet/medium');
  assert.equal(pairOf(FAILED(2)), 'sonnet/high');
  assert.equal(pairOf(FAILED(9)), 'sonnet/high');
  assert.equal(pairOf(['mechanical', ...FAILED(9)]), 'haiku/high');
  assert.equal(pairOf(['judgment', ...FAILED(9)]), 'opus/xhigh');
});

test('a risky domain adds no effort point (Decision 15)', () => {
  for (const domain of RISKY) {
    assert.equal(pairOf([], [], domain), 'opus/medium');
    assert.equal(pairOf(['mechanical'], [], domain), 'opus/low');
    assert.equal(pairOf(['mechanical', 'big'], [], domain), 'opus/medium');
  }
});

test('R1, R2 and R3 never start below opus/medium (Decision 9)', () => {
  const floor = LADDER.indexOf('opus/medium');
  assert.ok(LADDER.indexOf(pairOf(['judgment'])) >= floor);
  assert.ok(LADDER.indexOf(pairOf([], [], 'security')) >= floor);
  assert.ok(LADDER.indexOf(pairOf(['unknown-cause', 'no-proof'])) >= floor);
});

test('R6 starts at opus/low (Decision 9)', () => {
  assert.equal(pairOf(['mechanical'], [], 'data'), 'opus/low');
});

test('memory moves up one step after 2 model-fails at the start pair in 90 days', () => {
  assert.equal(pairOf([], entries(2, 'sonnet/low', 'model-fail')), 'sonnet/medium');
  assert.equal(pairOf([], entries(1, 'sonnet/low', 'model-fail')), 'sonnet/low');
  assert.equal(pairOf([], entries(2, 'sonnet/medium', 'model-fail')), 'sonnet/low');
  assert.equal(pairOf(FAILED(2), entries(2, 'sonnet/high', 'model-fail')), 'opus/medium');
});

test('memory moves up at most one step and stays at opus/xhigh', () => {
  assert.equal(pairOf([], entries(9, 'sonnet/low', 'model-fail')), 'sonnet/medium');
  assert.equal(pairOf(['judgment', ...FAILED(9)], entries(9, 'opus/xhigh', 'model-fail', { rule: 'R1' })), 'opus/xhigh');
});

test('the 90 day window includes day 90 and excludes day 91', () => {
  const failsAt = (days) => entries(2, 'sonnet/low', 'model-fail', { date: daysAgo(days) });
  assert.equal(pairOf([], failsAt(90)), 'sonnet/medium');
  assert.equal(pairOf([], failsAt(91)), 'sonnet/low');
});

test('memory moves down one step after 5 full-proof passes and no model-fail at the step', () => {
  assert.equal(pairOf(['big'], entries(5, 'sonnet/medium', 'pass')), 'sonnet/low');
  assert.equal(pairOf(['big'], [...entries(3, 'sonnet/medium', 'pass'), ...entries(2, 'sonnet/low', 'pass')]), 'sonnet/low');
  assert.equal(pairOf(['big'], entries(4, 'sonnet/medium', 'pass')), 'sonnet/medium');
});

test('a model-fail at the step below stops the move down', () => {
  assert.equal(pairOf(['big'], [...entries(5, 'sonnet/medium', 'pass'), ...entries(1, 'sonnet/low', 'model-fail')]), 'sonnet/medium');
});

test('the 30 day window includes day 30 and excludes day 31', () => {
  assert.equal(pairOf(['big'], entries(5, 'sonnet/medium', 'pass', { date: daysAgo(30) })), 'sonnet/low');
  assert.equal(pairOf(['big'], entries(5, 'sonnet/medium', 'pass', { date: daysAgo(31) })), 'sonnet/medium');
  const oldFail = entries(1, 'sonnet/low', 'model-fail', { date: daysAgo(31) });
  assert.equal(pairOf(['big'], [...entries(5, 'sonnet/medium', 'pass'), ...oldFail]), 'sonnet/low');
});

test('memory never goes below the floor of the rule', () => {
  assert.equal(pairOf([], entries(9, 'sonnet/low', 'pass')), 'sonnet/low');
  assert.equal(pairOf(['mechanical'], entries(9, 'haiku/low', 'pass', { rule: 'R4' })), 'haiku/low');
  assert.equal(pairOf(['judgment'], entries(9, 'opus/medium', 'pass', { rule: 'R1' })), 'opus/medium');
});

test('passes count only with a full proof and only for the same rule', () => {
  const sonnetMedium = ['big'];
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { proof: 'partial' })), 'sonnet/medium');
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { proof: undefined })), 'sonnet/medium');
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { rule: 'R4' })), 'sonnet/medium');
});

test('outcomes without a rule id do not steer, up or down', () => {
  const unruled = { rule: undefined };
  assert.equal(pairOf(['big'], entries(5, 'sonnet/medium', 'pass', unruled)), 'sonnet/medium');
  assert.equal(pairOf([], entries(5, 'sonnet/low', 'model-fail', unruled)), 'sonnet/low');
});

test('a down move is skipped when an up move applies', () => {
  const log = [...entries(2, 'sonnet/medium', 'model-fail'), ...entries(5, 'sonnet/low', 'pass')];
  assert.equal(pairOf(['big'], log), 'sonnet/high');
});

test('other failure kinds do not count as model-fails', () => {
  assert.equal(pairOf([], entries(4, 'sonnet/low', 'brief-fail')), 'sonnet/low');
});

test('B01 to B12 give at least 8 different pairs', () => {
  const pairs = SCENARIOS.filter((scenario) => /^B\d\d$/.test(scenario.id)).map((scenario) => runScenario(REPOSITORY_ROOT, scenario).actual);
  assert.equal(pairs.length, 12);
  assert.ok(new Set(pairs).size >= 8, `only ${new Set(pairs).size} different pairs: ${pairs.join(', ')}`);
});

test('no trait combination returns fable or max', () => {
  const words = ['judgment', 'unknown-cause', 'no-proof', 'big', 'coupled', 'mechanical'];
  let seen = 0;
  for (let mask = 0; mask < 2 ** words.length; mask += 1) for (const domain of ['backend', 'security']) for (const fails of [0, 1, 2, 5]) {
    const traits = [...words.filter((_word, index) => mask & (1 << index)), ...FAILED(fails)];
    const { model, effort } = resultOf(traits, [], domain);
    assert.ok(['haiku', 'sonnet', 'opus'].includes(model), `${model} for ${domain} ${traits}`);
    assert.ok(['low', 'medium', 'high', 'xhigh'].includes(effort), `${effort} for ${domain} ${traits}`);
    seen += 1;
  }
  assert.equal(seen, 2 ** words.length * 2 * 4);
});

function runCli(args, outcomes = []) {
  const home = tempDir('route-cli-');
  const log = path.join(home, 'outcomes.jsonl');
  fs.writeFileSync(log, outcomes.map((entry) => JSON.stringify(entry)).join('\n'));
  const repo = path.join(home, 'repo');
  fs.mkdirSync(repo);
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...args], { cwd: repo, encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: log, TMPDIR: home } });
  return { ...result, home, repo };
}

const BUILD = 'Build a task, or write a skill, agent or doc';
const WORDS = [BUILD, 'docs', 'mechanical'];

test('the CLI prints one JSON line with model, effort and a reason naming the rule (Decision 11)', () => {
  const result = runCli(WORDS);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim().split('\n').length, 1);
  const printed = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(printed), ['model', 'effort', 'reason']);
  assert.equal(printed.model, 'haiku');
  assert.equal(printed.effort, 'low');
  assert.match(printed.reason, /^R4 /);
});

test('a precise edit in a risky domain prints opus low R6 (Decision 15)', () => {
  const printed = JSON.parse(runCli([BUILD, 'security', 'mechanical']).stdout);
  assert.deepEqual([printed.model, printed.effort], ['opus', 'low']);
  assert.match(printed.reason, /^R6 /);
});

test('unknown-cause and no-proof print an opus R3 route (Decision 11)', () => {
  const printed = JSON.parse(runCli([BUILD, 'backend', 'unknown-cause', 'no-proof']).stdout);
  assert.equal(printed.model, 'opus');
  assert.match(printed.reason, /^R3 /);
});

const routesOf = (result) => JSON.parse(fs.readFileSync(path.join(result.home, 'bossy', `route-recent-${keyOf(fs.realpathSync(result.repo))}.json`), 'utf8'));

test('the CLI adds the route to the recent routes of this checkout', () => {
  const [{ at, kind, domain, judgment, ...rest }] = routesOf(runCli(WORDS));
  assert.deepEqual(rest, { model: 'haiku', effort: 'low', rule: 'R4', isLaunched: false });
  assert.ok(Math.abs(Date.now() - Date.parse(at)) < 60000, at);
});

test('the CLI names the file and line of a damaged log line and still routes', () => {
  const log = path.join(tempDir('route-log-'), 'outcomes.jsonl');
  fs.writeFileSync(log, '{"outcome":"user-floor","model":"op\nnull\n\n');
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...WORDS], { cwd: tempDir('route-repo-'), encoding: 'utf8', env: { ...process.env, TMPDIR: tempDir('route-tmp-'), BOSSY_ROUTE_MEMORY: log } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).model, 'haiku');
  assert.deepEqual(result.stderr.trim().split('\n'), [1, 2].map((line) => `${log} line ${line} is not a log entry and is skipped`));
});

test('an unreadable log counts as empty for the CLI and says so', () => {
  const log = tempDir('route-log-');
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...WORDS], { cwd: tempDir('route-repo-'), encoding: 'utf8', env: { ...process.env, TMPDIR: tempDir('route-tmp-'), BOSSY_ROUTE_MEMORY: log } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /cannot be read and counts as empty/);
});

test('a failed CLI call leaves no open haiku route behind', () => {
  const first = runCli(WORDS);
  const failed = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...WORDS, 'money'], { cwd: first.repo, encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: path.join(first.home, 'outcomes.jsonl'), TMPDIR: first.home } });
  assert.equal(failed.status, 1);
  assert.deepEqual(routesOf(first).map(({ model, isLaunched }) => ({ model, isLaunched })), [{ model: 'haiku', isLaunched: true }]);
});

test('a failed CLI call under a lock left by a killed process names the lock and prints no stack trace', () => {
  const first = runCli(WORDS);
  const lock = path.join(first.home, 'bossy', `route-recent-${keyOf(fs.realpathSync(first.repo))}.json.lock`);
  fs.mkdirSync(lock);
  const failed = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...WORDS, 'money'], { cwd: first.repo, encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: path.join(first.home, 'outcomes.jsonl'), TMPDIR: first.home } });
  assert.equal(failed.status, 1);
  assert.equal(failed.stderr.trim().split('\n').length, 2, failed.stderr);
  assert.match(failed.stderr, /trait money is not one of.*\n.*route-recent-.*stays locked/);
});

const HARD = 'Build a hard script or hook';
const CRITICAL = 'Diagnose at a critical boundary or decide an architecture';
const today = () => new Date().toISOString().slice(0, 10);
const lastPickOf = (result) => routesOf(result).map(({ kind, domain, judgment }) => ({ kind, domain, judgment })).at(-1);
const userFloor = (more) => ({ date: today(), kind: HARD, domain: 'infra', model: 'opus', effort: 'high', outcome: 'user-floor', ...more });

test('a live user floor for that kind and domain raises the result (Decision 11)', () => {
  const result = runCli([HARD, 'infra'], [userFloor()]);
  assert.equal(result.status, 0, result.stderr);
  const printed = JSON.parse(result.stdout);
  assert.equal(`${printed.model}/${printed.effort}`, 'opus/high');
});

test('a user floor of another kind, another domain or over 90 days old does not raise the result', () => {
  const old = new Date(Date.now() - 91 * DAY).toISOString().slice(0, 10);
  const result = runCli([HARD, 'infra'], [userFloor({ domain: 'docs' }), userFloor({ kind: CRITICAL }), userFloor({ date: old })]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).model, 'sonnet');
});

test('the CLI stores the kind, domain and judgment of the route (Decision 11)', () => {
  assert.deepEqual(lastPickOf(runCli([HARD, 'infra'])), { kind: HARD, domain: 'infra', judgment: 'no' });
  assert.deepEqual(lastPickOf(runCli([HARD, 'infra', 'judgment'])), { kind: HARD, domain: 'infra', judgment: 'yes' });
});

test('the critical boundary kind counts as judgment yes', () => {
  const result = runCli([CRITICAL, 'backend']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(JSON.parse(result.stdout).reason, /^R1 /);
  assert.deepEqual(lastPickOf(result), { kind: CRITICAL, domain: 'backend', judgment: 'yes' });
});

test('a kind or domain outside the list exits 1 and names it (Decision 11)', () => {
  for (const [args, word] of [[['Do a thing', 'infra'], 'Do a thing'], [[HARD, 'space'], 'space'], [[HARD], 'domain']]) {
    const result = runCli(args);
    assert.equal(result.status, 1, args.join(' '));
    assert.match(result.stderr, new RegExp(word));
  }
});

test('a word outside the traits, a second domain or any --flag exits 1 and names it (Decision 11)', () => {
  for (const word of ['maybe', 'docs', '--cause', '--risk']) {
    const result = runCli([HARD, 'infra', word, 'known']);
    assert.equal(result.status, 1, word);
    assert.match(result.stderr, new RegExp(word));
  }
});

test('failed may repeat and each one adds a point (Decision 11)', () => {
  assert.equal(JSON.parse(runCli([BUILD, 'backend', 'failed', 'failed']).stdout).effort, 'high');
});

test('the CLI reads rule outcomes from the memory log', () => {
  const log = entries(2, 'sonnet/low', 'model-fail', { date: new Date().toISOString().slice(0, 10) });
  const result = runCli([BUILD, 'backend'], log);
  assert.equal(JSON.parse(result.stdout).effort, 'medium');
});

test('--list prints the kinds, domains and traits a call may use', () => {
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), '--list'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^kinds: Find a file or a fact \|/m);
  assert.match(result.stdout, /^domains: security, data,/m);
  assert.match(result.stdout, /^traits: .*judgment/m);
});
