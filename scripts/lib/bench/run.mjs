import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { present, sum } from '../stats.mjs';
import { CONTROL_LINE, evalsOneArm, groupArms, isPluginless, LEAD_ARMS, RUN_KEYS, SUFFIX } from './arms.mjs';
import { caseHash, caseHashes } from './cases.mjs';
import { bareFolder, evalArgs, groupArgs } from './eval-args.mjs';
import { runEvalGroup } from './eval-process.mjs';
import { fail } from './fail.mjs';
import { pluginlessTarget } from './pluginless-target.mjs';
import { storeRuns } from './store-runs.mjs';
import { handOffField, leadFields } from './trace-usage.mjs';

const runStamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

function claudeVersion() {
  const result = spawnSync('claude', ['--version'], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim().split(/\s+/)[0] : 'unknown';
}

function benchHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-home-'));
  fs.mkdirSync(path.join(home, '.claude', 'bossy'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'bossy', 'mode'), 'off\n');
  return home;
}

function globalNodeModulesOf(searchPath) {
  const npmCommand = searchPath.split(path.delimiter).map((dir) => path.join(dir, 'npm')).find((file) => fs.existsSync(file));
  return npmCommand ? [path.resolve(fs.realpathSync(npmCommand), '..', '..', '..')] : [];
}

const evalEnv = (outputDir, home) => ({ ...process.env, PATH: [path.resolve('bin'), process.env.PATH, ...globalNodeModulesOf(process.env.PATH)].join(path.delimiter), NPM_CONFIG_UPDATE_NOTIFIER: 'false', BOSSY_ROUTE_MEMORY: path.join(outputDir, 'route-memory.jsonl'), BOSSY_HOME: home });

function armEnv(env, effort) {
  const own = { ...env, CLAUDE_CODE_EFFORT_LEVEL: effort };
  if (effort === null) delete own.CLAUDE_CODE_EFFORT_LEVEL;
  return own;
}

const runMeta = (options) => ({ date: new Date().toISOString().slice(0, 10), claudeVersion: claudeVersion(), runs: Number(options.runs) });

function storedArms(option, name) {
  if (option === 'bare-passive') return ['bare', 'passive'];
  if (option === 'passive') return ['passive'];
  return [name.endsWith(SUFFIX) ? 'bossy' : 'bare'];
}

async function evaluatePairs(options, cases, outputDir, home) {
  const env = armEnv(evalEnv(outputDir, home), options.skillEffort ? null : options.effort);
  const target = isPluginless(options) ? pluginlessTarget(options['eval-dir'], cases, ['bare']) : null;
  const evalRun = await runEvalGroup(evalArgs(options, outputDir, target), env, Math.ceil(Number(options['max-minutes']) * 60000), outputDir);
  if (target !== null) fs.rmSync(target, { recursive: true, force: true });
  if (evalRun.isTimedOut) fail(`the eval ran past --max-minutes ${options['max-minutes']} and was killed; its output dir is ${outputDir}`);
  if (evalRun.error) fail(`cannot start claude: ${evalRun.error.message}`);
  const aggregatePath = path.join(outputDir, 'aggregate-result.json');
  if (!fs.existsSync(aggregatePath)) fail(`the eval exited ${evalRun.status} and wrote no ${aggregatePath}`);
  return { status: evalRun.status, aggregate: JSON.parse(fs.readFileSync(aggregatePath, 'utf8')) };
}

export async function runBench(options, cases) {
  const evalDir = options['eval-dir'];
  const outputDir = path.resolve(evalDir, 'results', `${runStamp()}-${options.model}-${options.effort}`);
  const home = benchHome();
  const hashes = caseHashes(evalDir, cases);
  const { status, aggregate } = await evaluatePairs(options, cases, outputDir, home);
  const runsIn = (arms, arm) => arms?.[evalsOneArm(options) ? 'with' : RUN_KEYS[arm]] ?? [];
  const calls = (aggregate.cases ?? []).flatMap(({ name, arms }) => storedArms(options.arm, name).flatMap((arm) => runsIn(arms, arm).map((run) => ({
    name, arm, run, traceName: name,
    caseDir: path.resolve(evalDir, name),
    traceFields: options.arm === 'bossy' && arm === 'bossy' ? handOffField : undefined
  }))));
  const meta = { startModel: options.model, effort: options.effort, jobs: Number(options.jobs), ...runMeta(options), cases, caseHashes: hashes, evalStatus: status };
  return storeRuns(calls, { outputDir, meta, aggregates: [aggregate], isKeepingTraces: options.keepTraces, temporaryDirs: [home] });
}

const callRuns = (aggregate) => (aggregate.cases ?? []).flatMap((entry) => (entry.arms?.with ?? []).map((run) => ({ name: entry.name, run })));

async function runGroups(options, cases, target, env, outputDir) {
  const deadline = Date.now() + Math.ceil(Number(options['max-minutes']) * 60000);
  const cap = Number(options['max-cost-usd']);
  const done = [];
  let spent = 0;
  let largestGroup = 0;
  const arms = groupArms(options);
  const names = Object.keys(arms);
  const groupsAtOnce = Math.max(1, Math.floor(Number(options.jobs) / names.length));
  const groups = Array.from({ length: Number(options.runs) }, (_, index) => index + 1).flatMap((run) => cases.map((name, index) => {
    const order = names.map((_, offset) => names[(index + offset) % names.length]);
    return { run, name, order, calls: order.map((arm) => ({ arm, name, round: run, dir: path.join(outputDir, `${run}-${name}-${arm}`) })) };
  }));
  for (let start = 0; start < groups.length; start += groupsAtOnce) {
    const batch = groups.slice(start, start + groupsAtOnce);
    if (spent + largestGroup * batch.length > cap) return { done, stopReason: 'cost cap stopped the run' };
    for (const { run, name, order } of batch) console.log(`run ${run} ${name}: ${order.join(', ')}`);
    const group = batch.flatMap(({ calls }) => calls);
    const results = await Promise.all(group.map((call) => runEvalGroup(groupArgs(options, call, target, (cap - spent) / group.length), armEnv(env, arms[call.arm].effort), deadline - Date.now(), call.dir)));
    if (results.some((result) => result.isTimedOut)) return { done, stopReason: `the eval ran past --max-minutes ${options['max-minutes']} and every group was killed` };
    const broken = results.find((result) => result.error);
    if (broken) fail(`cannot start claude: ${broken.error.message}`);
    const hasAggregate = (call) => fs.existsSync(path.join(call.dir, 'aggregate-result.json'));
    const complete = batch.filter(({ calls }) => calls.every(hasAggregate));
    const finished = complete.flatMap(({ calls }) => calls.map((call) => ({ ...call, aggregate: JSON.parse(fs.readFileSync(path.join(call.dir, 'aggregate-result.json'), 'utf8')) })));
    const costOf = (calls) => sum(calls.flatMap(({ aggregate }) => callRuns(aggregate).map(({ run: own }) => own.costUsd).filter(present))) ?? 0;
    done.push(...finished);
    spent += costOf(finished);
    largestGroup = Math.max(largestGroup, ...complete.map(({ name, run }) => costOf(finished.filter((call) => call.name === name && call.round === run))));
    const missing = group.findIndex((call) => !hasAggregate(call));
    if (missing !== -1) return { done, stopReason: `the ${group[missing].arm} eval of ${group[missing].name} exited ${results[missing].status} and wrote no ${path.join(group[missing].dir, 'aggregate-result.json')}` };
  }
  return { done, stopReason: null };
}

function groupedHashes(evalDir, cases, controlDir) {
  const hashes = caseHashes(evalDir, cases.flatMap((name) => [name, name + SUFFIX]));
  if (controlDir === null) return hashes;
  return { ...hashes, ...Object.fromEntries(cases.map((name) => [`${name}-control`, caseHash(controlDir, name)])) };
}

export async function runGrouped(options, cases) {
  const isLeads = options.arm === 'leads';
  const evalDir = options['eval-dir'];
  const armSpecs = groupArms(options);
  const arms = Object.keys(armSpecs);
  const outputDir = path.resolve(evalDir, 'results', `${runStamp()}-${isLeads ? 'leads' : `${options.model}-interleaved`}`);
  const home = benchHome();
  const target = pluginlessTarget(evalDir, cases, [...new Set(arms.filter((arm) => !armSpecs[arm].hasPlugin).map((arm) => bareFolder(options, arm)))]);
  const { done, stopReason } = await runGroups(options, cases, target, evalEnv(outputDir, home), outputDir);
  const calls = done.flatMap(({ arm, aggregate }) => callRuns(aggregate).map(({ name, run }) => ({
    name, arm, run,
    traceName: arm === 'bare' || arm === 'bossy' ? name : `${name}-${arm}`,
    caseDir: armSpecs[arm].hasPlugin ? path.resolve(evalDir, name) : path.join(target, bareFolder(options, arm), name),
    traceFields: isLeads ? leadFields : undefined
  })));
  const started = isLeads ? { arm: 'leads', leadArms: LEAD_ARMS } : { arm: 'interleaved', startModel: options.model, effort: options.effort, controlLine: CONTROL_LINE };
  const hashes = groupedHashes(evalDir, cases, arms.includes('control') ? path.join(target, 'control') : null);
  const meta = { ...started, ...runMeta(options), cases: cases.flatMap((name) => [name, name + SUFFIX]), caseHashes: hashes, evalStatus: stopReason === null ? 0 : 2, stopReason };
  return storeRuns(calls, { outputDir, meta, aggregates: done.map(({ aggregate }) => aggregate), isKeepingTraces: options.keepTraces, temporaryDirs: [target, home] });
}
