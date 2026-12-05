import fs from 'node:fs';
import process from 'node:process';

const SUFFIX = '-orchestrate';
const RATIO = 0.8;
const EPSILON = 1e-9;

const money = (value) => `$${value.toFixed(4)}`;
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const passes = (runs, grader) => runs.filter((run) => (run.graders ?? []).some((entry) => entry.name === grader && entry.passed)).length;

function fail(message) {
  console.error(message);
  process.exit(2);
}

function readCases(files) {
  const pooled = new Map();
  for (const file of files) {
    let result;
    try {
      result = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      fail(`cannot read ${file}: ${error.message}`);
    }
    if (!Array.isArray(result.cases) || result.cases.length === 0) fail(`${file} has no cases`);
    for (const entry of result.cases) {
      const arms = pooled.get(entry.name) ?? { with: [], without: [] };
      arms.with.push(...(entry.arms?.with ?? []));
      arms.without.push(...(entry.arms?.without ?? []));
      pooled.set(entry.name, arms);
    }
  }
  return pooled;
}

function describe(base, label, runs, graders) {
  const costs = runs.map((run) => run.costUsd);
  const columns = graders.map((grader) => `${grader}=${passes(runs, grader)}/${runs.length}`);
  return [base, label, `runs=${runs.length}`, `mean=${money(mean(costs))}`, `min=${money(Math.min(...costs))}`, `max=${money(Math.max(...costs))}`, ...columns].join('  ');
}

function graderNames(runs) {
  return [...new Set(runs.flatMap((run) => (run.graders ?? []).map((entry) => entry.name)))];
}

const files = process.argv.slice(2);
if (files.length === 0) fail('usage: node scripts/cost-report.mjs <aggregate-result.json>...');

const cases = readCases(files);
const bases = [...new Set([...cases.keys()].map((name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name)))];
const failures = [];

for (const base of bases) {
  const bare = cases.get(base)?.without ?? [];
  const bossy = cases.get(base + SUFFIX)?.with ?? [];
  if (bare.length === 0) failures.push(`${base}: no bare runs (case ${base}, arm without)`);
  if (bossy.length === 0) failures.push(`${base}: no bossy runs (case ${base}${SUFFIX}, arm with)`);
  if (bare.length === 0 || bossy.length === 0) continue;
  const graders = graderNames([...bare, ...bossy]);
  console.log(describe(base, 'bare', bare, graders));
  console.log(describe(base, 'bossy', bossy, graders));
  const bareMean = mean(bare.map((run) => run.costUsd));
  const bossyMean = mean(bossy.map((run) => run.costUsd));
  if (bossyMean > RATIO * bareMean + EPSILON) failures.push(`${base}: bossy mean ${money(bossyMean)} is above ${RATIO} x bare mean ${money(bareMean)}`);
  const bareMin = Math.min(...bare.map((run) => run.costUsd));
  const bossyMax = Math.max(...bossy.map((run) => run.costUsd));
  if (bossyMax >= bareMin) failures.push(`${base}: bossy max ${money(bossyMax)} reaches bare min ${money(bareMin)}, so the gap is inside the spread`);
  for (const grader of graders) {
    const bossyPasses = passes(bossy, grader);
    const barePasses = passes(bare, grader);
    if (bossyPasses < barePasses) failures.push(`${base}: grader ${grader} passes ${bossyPasses} of ${bossy.length} bossy runs against ${barePasses} of ${bare.length} bare runs`);
  }
}

if (failures.length === 0) {
  console.log('MET');
} else {
  console.log('NOT MET');
  for (const line of failures) console.log(line);
  process.exitCode = 1;
}
