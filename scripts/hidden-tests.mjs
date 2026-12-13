import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';

const USAGE = [
  'usage: node scripts/hidden-tests.mjs run <case-dir> <workspace>',
  '       node scripts/hidden-tests.mjs score <results-dir>',
  '       node scripts/hidden-tests.mjs check [evals-dir]',
  ''
].join('\n');
const ARMS = ['with', 'without'];
const HIDDEN_TIMEOUT_MS = 300000;
const MAX_RUN_COST_USD = 1;

function runHiddenTests(caseDir, workspace) {
  const hiddenDir = path.join(caseDir, 'hidden');
  if (!fs.existsSync(hiddenDir)) throw new Error(`no hidden directory at ${hiddenDir}`);
  const files = fs.readdirSync(hiddenDir).filter((name) => name.endsWith('.test.mjs')).sort().map((name) => path.join(hiddenDir, name));
  if (files.length === 0) throw new Error(`no hidden/*.test.mjs in ${caseDir}`);
  if (!fs.existsSync(workspace)) throw new Error(`no workspace at ${workspace}`);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'hidden-tests-'));
  try {
    fs.cpSync(workspace, copy, { recursive: true });
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap', ...files], {
      cwd: copy,
      env,
      encoding: 'utf8',
      timeout: HIDDEN_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024
    });
    const output = result.stdout ?? '';
    const total = Number(/^# tests (\d+)$/m.exec(output)?.[1]);
    const passed = Number(/^# pass (\d+)$/m.exec(output)?.[1]);
    if (!(total > 0) || Number.isNaN(passed)) {
      throw new Error(`hidden tests of ${caseDir} on ${workspace} printed no test count (status ${result.status}): ${output}${result.stderr}`);
    }
    return { passed, total, output };
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
}

function runCommand(caseDir, workspace) {
  const { passed, total, output } = runHiddenTests(path.resolve(caseDir), path.resolve(workspace));
  process.stdout.write(`${output.replace(/\n*$/, '\n')}hidden ${passed}/${total}\n`);
}

function workspaceOf(tracePath) {
  return path.join(path.dirname(path.dirname(tracePath)), 'sealed', 'home', 'cwd');
}

function summarize(armRuns) {
  const passedRuns = armRuns.filter((run) => run.passed === run.total).length;
  return {
    passedRuns,
    runs: armRuns.length,
    passRate: passedRuns / armRuns.length,
    meanScore: armRuns.reduce((sum, run) => sum + run.score, 0) / armRuns.length,
    maxCostUsd: Math.max(...armRuns.map((run) => run.costUsd))
  };
}

function verdictOf(arms, allRuns) {
  if (!arms.with || !arms.without) return 'one arm: no verdict';
  if (allRuns.some((run) => run.costUsd > MAX_RUN_COST_USD)) return 'over cost: cut the case below $1.00 per run';
  if (arms.with.passRate === 0 && arms.without.passRate === 0) return 'both arms 0: check the hidden tests or make the case easier';
  if (arms.without.passedRuns * 3 > arms.without.runs * 2) return 'W/OUT above 2 of 3: make the case harder or tag it regression';
  return 'keep';
}

function scoreCommand(resultsDir) {
  const aggregate = JSON.parse(fs.readFileSync(path.join(resultsDir, 'aggregate-result.json'), 'utf8'));
  const runs = [];
  const cases = [];
  const lines = [];
  for (const entry of aggregate.cases) {
    const caseDir = path.join(aggregate.suite.root, entry.dir);
    if (!fs.existsSync(path.join(caseDir, 'hidden'))) continue;
    const caseRuns = [];
    const arms = {};
    for (const arm of ARMS) {
      if (!entry.arms[arm]?.length) continue;
      const armRuns = entry.arms[arm].map((run, index) => {
        if (!Number.isFinite(run.costUsd)) throw new Error(`${entry.name} ${arm} run ${index + 1} has no cost: costUsd is ${run.costUsd}`);
        const workspace = workspaceOf(run.tracePath);
        if (!fs.existsSync(workspace)) throw new Error(`no workspace at ${workspace}: rerun the case with --keep-temp`);
        const { passed, total } = runHiddenTests(caseDir, workspace);
        return { case: entry.name, arm, run: index + 1, passed, total, score: passed / total, costUsd: run.costUsd };
      });
      caseRuns.push(...armRuns);
      arms[arm] = summarize(armRuns);
    }
    const verdict = verdictOf(arms, caseRuns);
    runs.push(...caseRuns);
    for (const [arm, { passedRuns, ...armScore }] of Object.entries(arms)) {
      arms[arm] = armScore;
      lines.push(`${entry.name} ${arm}: pass rate ${armScore.passRate.toFixed(2)}, mean score ${armScore.meanScore.toFixed(2)}, max cost $${armScore.maxCostUsd.toFixed(2)}`);
    }
    lines.push(`${entry.name} verdict: ${verdict}`);
    cases.push({ case: entry.name, arms, verdict });
  }
  if (cases.length === 0) throw new Error(`no case with hidden tests in ${path.join(resultsDir, 'aggregate-result.json')}`);
  fs.writeFileSync(path.join(resultsDir, 'hidden-scores.json'), `${JSON.stringify({ runs, cases }, null, 2)}\n`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

function frontmatterOf(promptFile) {
  const lines = fs.readFileSync(promptFile, 'utf8').split('\n');
  const end = lines.indexOf('---', 1);
  return lines[0] === '---' && end > 0 ? lines.slice(1, end) : [];
}

function checkCommand(evalsDir) {
  const names = fs.readdirSync(evalsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(evalsDir, entry.name, 'prompt.md')))
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) throw new Error(`no case with a prompt.md in ${evalsDir}`);
  const problems = [];
  const lines = [];
  for (const name of names) {
    const tagged = frontmatterOf(path.join(evalsDir, name, 'prompt.md')).some((line) => /^tags:\s*\[(.*,)?\s*regression\s*(,.*)?\]\s*$/.test(line));
    if (!tagged) problems.push(`${name}: give tags: [regression]`);
    lines.push(`${name} ${tagged ? 'regression' : 'untagged'}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join('\n')}\n`);
    process.exitCode = 1;
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === 'run' && args.length === 2) runCommand(...args);
else if (command === 'score' && args.length === 1) scoreCommand(path.resolve(args[0]));
else if (command === 'check' && args.length <= 1) checkCommand(path.resolve(args[0] ?? path.join(ROOT, 'evals')));
else {
  process.stderr.write(USAGE);
  process.exit(2);
}
