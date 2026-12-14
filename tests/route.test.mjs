import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { route } from '../scripts/lib/route-rules.mjs';
import { keyOf } from '../scripts/lib/state-files.mjs';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';
import { runScenario, SCENARIOS } from './route-scenarios.mjs';

const TODAY = '2026-12-14';
const DAY = 86400000;
const BASE = { cause: 'known', proof: 'full', files: 1, lines: 1, mechanical: 'no', modules: 1, risk: 'none', judgment: 'no', fails: 0 };
const pairOf = (signals, outcomes = []) => {
  const { model, effort } = route({ ...BASE, ...signals }, outcomes, TODAY);
  return `${model}/${effort}`;
};
const daysAgo = (days) => new Date(Date.parse(TODAY) - days * DAY).toISOString().slice(0, 10);
const entries = (count, pair, outcome, more = {}) => Array.from({ length: count }, () => ({ date: daysAgo(1), rule: 'R5', model: pair.split('/')[0], effort: pair.split('/')[1], outcome, proof: 'full', ...more }));

test('R1 judgment yes picks opus whatever else is easy', () => {
  const result = route({ ...BASE, mechanical: 'yes', judgment: 'yes' }, [], TODAY);
  assert.equal(result.rule, 'R1');
  assert.equal(`${result.model}/${result.effort}`, 'opus/medium');
});

test('R2 risk of security or data picks opus and beats a mechanical change', () => {
  for (const risk of ['security', 'data']) {
    const result = route({ ...BASE, mechanical: 'yes', risk }, [], TODAY);
    assert.equal(result.rule, 'R2');
    assert.equal(result.model, 'opus');
  }
});

test('R3 unknown cause without a full proof picks opus; with a full proof it does not', () => {
  assert.equal(route({ ...BASE, cause: 'unknown', proof: 'none' }, [], TODAY).rule, 'R3');
  assert.equal(route({ ...BASE, cause: 'unknown', proof: 'partial' }, [], TODAY).rule, 'R3');
  assert.equal(route({ ...BASE, cause: 'unknown' }, [], TODAY).rule, 'R5');
});

test('R4 needs mechanical, a full proof and a known cause', () => {
  assert.equal(route({ ...BASE, mechanical: 'yes' }, [], TODAY).rule, 'R4');
  assert.equal(route({ ...BASE, mechanical: 'yes', proof: 'partial' }, [], TODAY).rule, 'R5');
  assert.equal(route({ ...BASE, mechanical: 'yes', cause: 'unknown' }, [], TODAY).rule, 'R5');
});

test('R5 takes the rest and names its rule in the reason', () => {
  const result = route(BASE, [], TODAY);
  assert.equal(result.rule, 'R5');
  assert.match(result.reason, /^R5 /);
});

test('effort points: size, coupling and each earlier fail each add one', () => {
  assert.equal(pairOf({ files: 4 }), 'sonnet/medium');
  assert.equal(pairOf({ files: 3, lines: 41 }), 'sonnet/medium');
  assert.equal(pairOf({ files: 3, lines: 40 }), 'sonnet/low');
  assert.equal(pairOf({ modules: 3 }), 'sonnet/medium');
  assert.equal(pairOf({ modules: 2 }), 'sonnet/low');
  assert.equal(pairOf({ fails: 1 }), 'sonnet/medium');
  assert.equal(pairOf({ fails: 2 }), 'sonnet/high');
  assert.equal(pairOf({ fails: 9 }), 'sonnet/high');
  assert.equal(pairOf({ mechanical: 'yes', fails: 9 }), 'haiku/high');
  assert.equal(pairOf({ judgment: 'yes', fails: 9 }), 'opus/xhigh');
});

test('opus never starts below its floor of medium', () => {
  assert.equal(pairOf({ judgment: 'yes' }), 'opus/medium');
});

test('memory moves up one step after 2 model-fails at the start pair in 90 days', () => {
  assert.equal(pairOf({}, entries(2, 'sonnet/low', 'model-fail')), 'sonnet/medium');
  assert.equal(pairOf({}, entries(1, 'sonnet/low', 'model-fail')), 'sonnet/low');
  assert.equal(pairOf({}, entries(2, 'sonnet/medium', 'model-fail')), 'sonnet/low');
  assert.equal(pairOf({ fails: 2 }, entries(2, 'sonnet/high', 'model-fail')), 'opus/medium');
});

test('memory moves up at most one step and stays at opus/xhigh', () => {
  assert.equal(pairOf({}, entries(9, 'sonnet/low', 'model-fail')), 'sonnet/medium');
  assert.equal(pairOf({ judgment: 'yes', fails: 9 }, entries(9, 'opus/xhigh', 'model-fail', { rule: 'R1' })), 'opus/xhigh');
});

test('the 90 day window includes day 90 and excludes day 91', () => {
  const failsAt = (days) => entries(2, 'sonnet/low', 'model-fail', { date: daysAgo(days) });
  assert.equal(pairOf({}, failsAt(90)), 'sonnet/medium');
  assert.equal(pairOf({}, failsAt(91)), 'sonnet/low');
});

test('memory moves down one step after 5 full-proof passes and no model-fail at the step', () => {
  assert.equal(pairOf({ files: 4 }, entries(5, 'sonnet/medium', 'pass')), 'sonnet/low');
  assert.equal(pairOf({ files: 4 }, [...entries(3, 'sonnet/medium', 'pass'), ...entries(2, 'sonnet/low', 'pass')]), 'sonnet/low');
  assert.equal(pairOf({ files: 4 }, entries(4, 'sonnet/medium', 'pass')), 'sonnet/medium');
});

test('a model-fail at the step below stops the move down', () => {
  assert.equal(pairOf({ files: 4 }, [...entries(5, 'sonnet/medium', 'pass'), ...entries(1, 'sonnet/low', 'model-fail')]), 'sonnet/medium');
});

test('the 30 day window includes day 30 and excludes day 31', () => {
  assert.equal(pairOf({ files: 4 }, entries(5, 'sonnet/medium', 'pass', { date: daysAgo(30) })), 'sonnet/low');
  assert.equal(pairOf({ files: 4 }, entries(5, 'sonnet/medium', 'pass', { date: daysAgo(31) })), 'sonnet/medium');
  const oldFail = entries(1, 'sonnet/low', 'model-fail', { date: daysAgo(31) });
  assert.equal(pairOf({ files: 4 }, [...entries(5, 'sonnet/medium', 'pass'), ...oldFail]), 'sonnet/low');
});

test('memory never goes below the floor of the rule', () => {
  assert.equal(pairOf({}, entries(9, 'sonnet/low', 'pass')), 'sonnet/low');
  assert.equal(pairOf({ mechanical: 'yes' }, entries(9, 'haiku/low', 'pass', { rule: 'R4' })), 'haiku/low');
  assert.equal(pairOf({ judgment: 'yes' }, entries(9, 'opus/medium', 'pass', { rule: 'R1' })), 'opus/medium');
});

test('passes count only with a full proof and only for the same rule', () => {
  const sonnetMedium = { files: 4 };
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { proof: 'partial' })), 'sonnet/medium');
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { proof: undefined })), 'sonnet/medium');
  assert.equal(pairOf(sonnetMedium, entries(5, 'sonnet/medium', 'pass', { rule: 'R4' })), 'sonnet/medium');
});

test('outcomes without a rule id do not steer, up or down', () => {
  const unruled = { rule: undefined };
  assert.equal(pairOf({ files: 4 }, entries(5, 'sonnet/medium', 'pass', unruled)), 'sonnet/medium');
  assert.equal(pairOf({}, entries(5, 'sonnet/low', 'model-fail', unruled)), 'sonnet/low');
});

test('a down move is skipped when an up move applies', () => {
  const log = [...entries(2, 'sonnet/medium', 'model-fail'), ...entries(5, 'sonnet/low', 'pass')];
  assert.equal(pairOf({ files: 4 }, log), 'sonnet/high');
});

test('other failure kinds do not count as model-fails', () => {
  assert.equal(pairOf({}, entries(4, 'sonnet/low', 'brief-fail')), 'sonnet/low');
});

test('B01 to B10 give at least 8 different pairs', () => {
  const pairs = SCENARIOS.filter((scenario) => /^B\d\d$/.test(scenario.id)).map((scenario) => runScenario(REPOSITORY_ROOT, scenario).actual);
  assert.equal(pairs.length, 10);
  assert.ok(new Set(pairs).size >= 8, `only ${new Set(pairs).size} different pairs: ${pairs.join(', ')}`);
});

test('no signal combination returns fable or max', () => {
  let seen = 0;
  for (const cause of ['known', 'unknown']) for (const proof of ['full', 'partial', 'none']) for (const files of [1, 4]) for (const lines of [1, 41]) for (const modules of [1, 3]) for (const mechanical of ['yes', 'no']) for (const risk of ['none', 'security', 'data']) for (const judgment of ['yes', 'no']) for (const fails of [0, 1, 2, 5]) {
    const { model, effort } = route({ cause, proof, files, lines, modules, mechanical, risk, judgment, fails }, [], TODAY);
    assert.ok(['haiku', 'sonnet', 'opus'].includes(model), `${model} for ${cause} ${proof} ${files} ${lines} ${modules} ${mechanical} ${risk} ${judgment} ${fails}`);
    assert.ok(['low', 'medium', 'high', 'xhigh'].includes(effort), `${effort} for ${cause} ${proof} ${files} ${lines} ${modules} ${mechanical} ${risk} ${judgment} ${fails}`);
    seen += 1;
  }
  assert.equal(seen, 2 * 3 * 2 * 2 * 2 * 2 * 3 * 2 * 4);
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

const FLAGS = ['--cause', 'known', '--proof', 'full', '--mechanical', 'yes', '--files', '1', '--lines', '1', '--modules', '1', '--risk', 'none', '--judgment', 'no', '--fails', '0'];

test('the CLI prints one JSON line with model, effort and a reason naming the rule', () => {
  const result = runCli(FLAGS);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim().split('\n').length, 1);
  const printed = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(printed), ['model', 'effort', 'reason']);
  assert.equal(printed.model, 'haiku');
  assert.equal(printed.effort, 'low');
  assert.match(printed.reason, /R4/);
});

test('the CLI writes the last route for this checkout', () => {
  const result = runCli(FLAGS);
  const file = path.join(result.home, 'bossy', `route-last-route-${keyOf(fs.realpathSync(result.repo))}.json`);
  const { at, ...rest } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(rest, { model: 'haiku', effort: 'low', rule: 'R4' });
  assert.ok(Math.abs(Date.now() - Date.parse(at)) < 60000, at);
});

test('a failed CLI call leaves no last route behind', () => {
  const first = runCli(FLAGS);
  const file = path.join(first.home, 'bossy', `route-last-route-${keyOf(fs.realpathSync(first.repo))}.json`);
  const failed = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, 'scripts/route.mjs'), ...FLAGS, '--risk', 'money'], { cwd: first.repo, encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: path.join(first.home, 'outcomes.jsonl'), TMPDIR: first.home } });
  assert.equal(failed.status, 1);
  assert.equal(fs.existsSync(file), false);
});

const HARD = 'Build a hard script or hook';
const CRITICAL = 'Diagnose at a critical boundary or decide an architecture';
const today = () => new Date().toISOString().slice(0, 10);
const lastPickOf = (result) => JSON.parse(fs.readFileSync(path.join(result.home, 'bossy', `route-last-pick-${keyOf(fs.realpathSync(result.repo))}.json`), 'utf8'));
const userFloor = (more) => ({ date: today(), kind: HARD, domain: 'infra', model: 'opus', effort: 'high', outcome: 'user-floor', ...more });

test('with --kind and --domain a live user floor for that kind and domain raises the result', () => {
  const result = runCli([...FLAGS, '--kind', HARD, '--domain', 'infra'], [userFloor()]);
  assert.equal(result.status, 0, result.stderr);
  const printed = JSON.parse(result.stdout);
  assert.equal(`${printed.model}/${printed.effort}`, 'opus/high');
});

test('a user floor of another kind, another domain or over 90 days old does not raise the result', () => {
  const old = new Date(Date.now() - 91 * DAY).toISOString().slice(0, 10);
  const result = runCli([...FLAGS, '--kind', HARD, '--domain', 'infra'], [userFloor({ domain: 'docs' }), userFloor({ kind: CRITICAL }), userFloor({ date: old })]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).model, 'haiku');
});

test('without --kind and --domain user floors are ignored and no last pick is written', () => {
  const result = runCli(FLAGS, [userFloor()]);
  assert.equal(JSON.parse(result.stdout).model, 'haiku');
  assert.equal(fs.existsSync(path.join(result.home, 'bossy', `route-last-pick-${keyOf(fs.realpathSync(result.repo))}.json`)), false);
});

test('with --kind and --domain the CLI writes the last pick as pick does', () => {
  assert.deepEqual(lastPickOf(runCli([...FLAGS, '--kind', HARD, '--domain', 'infra'])), { kind: HARD, domain: 'infra', judgment: 'no' });
});

test('the critical boundary kind counts as judgment yes', () => {
  const result = runCli([...FLAGS, '--kind', CRITICAL, '--domain', 'backend']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(JSON.parse(result.stdout).reason, /^R1 /);
  assert.deepEqual(lastPickOf(result), { kind: CRITICAL, domain: 'backend', judgment: 'yes' });
});

test('a kind or domain outside the list exits 1 and names the flag', () => {
  for (const [name, value] of [['kind', 'Do a thing'], ['domain', 'space']]) {
    const result = runCli([...FLAGS, '--kind', HARD, '--domain', 'infra', `--${name}`, value]);
    assert.equal(result.status, 1, `${name} ${value}`);
    assert.match(result.stderr, new RegExp(`--${name}`));
  }
});

test('the CLI reads rule outcomes from the memory log', () => {
  const log = entries(2, 'sonnet/low', 'model-fail', { date: new Date().toISOString().slice(0, 10) });
  const result = runCli(['--cause', 'known', '--proof', 'full', '--files', '1', '--lines', '1'], log);
  assert.equal(JSON.parse(result.stdout).effort, 'medium');
});

test('a missing required flag exits 1 and names the flag', () => {
  for (const name of ['cause', 'proof', 'files', 'lines']) {
    const args = ['--cause', 'known', '--proof', 'full', '--files', '1', '--lines', '1'];
    const at = args.indexOf(`--${name}`);
    const result = runCli(args.toSpliced(at, 2));
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`--${name}`));
  }
});

test('a value outside the list exits 1 and names the flag', () => {
  for (const [name, value] of [['cause', 'maybe'], ['proof', 'some'], ['mechanical', 'sometimes'], ['risk', 'money'], ['judgment', 'maybe'], ['files', 'many'], ['lines', '-1'], ['modules', '1.5'], ['fails', 'x']]) {
    const result = runCli([...FLAGS, `--${name}`, value]);
    assert.equal(result.status, 1, `${name} ${value}`);
    assert.match(result.stderr, new RegExp(`--${name}`));
  }
});
