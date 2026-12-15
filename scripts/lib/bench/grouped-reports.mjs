import { geometricMean, mean, median, present } from '../stats.mjs';
import { baseOf, INTERLEAVED_ARMS, leadStarts } from './arms.mjs';
import { bulletsOf, callCell, handOffCell, intervalText, lineCell, markdownTable, modelCell, money, passText, plainTable, unique, verdictOf, versionText } from './cells.mjs';

const TARGET_RATIO = 0.9;
const groupedBases = (runs, metas) => [...new Set([...metas.flatMap((meta) => meta.covered), ...runs.map((run) => run.case)].map(baseOf))].sort();
const runsOf = (runs, base, arm) => runs.filter((run) => baseOf(run.case) === base && run.arm === arm);

function armCells(own) {
  const tokens = mean(own.map((run) => run.tokens?.output));
  const seconds = mean(own.map((run) => run.seconds));
  return [passText(own), money(mean(own.map((run) => run.costUsd))), tokens === null ? 'no data' : String(Math.round(tokens)), seconds === null ? 'no data' : `${Math.round(seconds)}s`];
}

function metricRatios(runs, bases, arm, baseline, read) {
  return bases.flatMap((base) => {
    const [other, own] = [baseline, arm].map((side) => runsOf(runs, base, side).map(read));
    if (other.length === 0 || own.length === 0 || !other.every(present) || !own.every(present) || !(median(other) > 0) || !(median(own) > 0)) return [];
    return [median(own) / median(other)];
  });
}

const costRatios = (runs, bases, arm, baseline) => metricRatios(runs, bases, arm, baseline, (run) => run.costUsd);

export function leadsReport(runs, metas) {
  const bases = groupedBases(runs, metas);
  const leadArms = Object.assign({}, ...metas.map((meta) => meta.leadArms));
  const arms = Object.keys(leadArms);
  const stopReason = metas.map((meta) => meta.stopReason).find(Boolean);
  const wanted = metas.reduce((total, meta) => total + meta.runs, 0);
  const columns = ['Case', 'Arm', 'Passed', 'Cost', 'Output tokens', 'Time', 'Agent calls', 'Lead models', 'Worker models', 'Hand-off'];
  const rows = bases.flatMap((base) => arms.map((arm) => {
    const own = runsOf(runs, base, arm);
    return [base, arm, ...armCells(own), callCell(own, 'agentCalls'), modelCell(own, 'leadModels'), modelCell(own, 'workerModels'), handOffCell(own)];
  }));
  const metrics = [['cost', (run) => run.costUsd], ['output tokens', (run) => run.tokens?.output], ['time', (run) => run.seconds]];
  const ratios = arms.filter((arm) => arm !== 'bossy').flatMap((arm) => metrics.map(([name, read]) => `bossy / ${arm} ${name}: ${intervalText(metricRatios(runs, bases, 'bossy', arm, read))}`));
  const failures = bases.flatMap((base) => arms.filter((arm) => runsOf(runs, base, arm).length < wanted).map((arm) => `${base}: ${runsOf(runs, base, arm).length} of ${wanted} ${arm} runs`));
  if (stopReason) failures.push(`stopped early, so the result is incomplete: ${stopReason}`);
  const header = `Start: ${leadStarts(leadArms)}. ${bases.length} cases, ${unique(metas.map((meta) => meta.runs))} runs per task, ${versionText(metas)}`;
  const verdict = failures.length === 0 ? 'COMPLETE' : 'INCOMPLETE';
  return {
    lines: [header, plainTable(rows, columns), '', ...ratios, verdict, ...failures],
    blocks: [header, markdownTable(rows, columns), bulletsOf(ratios).join('\n'), verdict, ...(failures.length > 0 ? [bulletsOf(failures).join('\n')] : [])],
    failures
  };
}

export function interleavedReport(runs, metas) {
  const bases = groupedBases(runs, metas);
  const stopReason = metas.map((meta) => meta.stopReason).find(Boolean);
  const stopped = stopReason ? `: ${stopReason}` : '';
  const ownRuns = (base, arm) => runsOf(runs, base, arm);
  const columns = ['Case', 'Arm', 'Passed', 'Cost', 'Output tokens', 'Time', 'Lines', 'Agent calls', 'Script calls'];
  const rows = bases.flatMap((base) => INTERLEAVED_ARMS.map((arm) => {
    const own = ownRuns(base, arm);
    return [base, arm, ...armCells(own), lineCell(own), callCell(own, 'agentCalls'), callCell(own, 'bossyScriptCalls')];
  }));
  const failures = bases.flatMap((base) => INTERLEAVED_ARMS.filter((arm) => ownRuns(base, arm).length === 0).map((arm) => `${base}: no ${arm} runs${stopped}`));
  const [bossyRatios, controlRatios] = ['bossy', 'control'].map((arm) => costRatios(runs, bases, arm, 'bare'));
  const lines = [`bossy / bare cost: ${intervalText(bossyRatios)} (target at most ${TARGET_RATIO}x)`, `control / bare cost: ${intervalText(controlRatios)}`];
  if (bossyRatios.length === 0) failures.push('bossy / bare cost: no data');
  else if (geometricMean(bossyRatios) > TARGET_RATIO) failures.push(`bossy / bare cost ${geometricMean(bossyRatios).toFixed(2)}x is above ${TARGET_RATIO}x`);
  const passes = (arm) => runs.filter((run) => run.arm === arm && run.passed).length;
  if (passes('bossy') < passes('bare')) failures.push(`bossy passes ${passes('bossy')} runs against ${passes('bare')} bare`);
  if (stopReason) failures.push(`stopped early, so the result is incomplete: ${stopReason}`);
  const header = `Start: ${unique(metas.map((meta) => meta.startModel))}, bare, control and bossy at ${unique(metas.map((meta) => meta.effort))}. ${bases.length} cases, ${unique(metas.map((meta) => meta.runs))} runs per task, ${versionText(metas)}`;
  return {
    lines: [header, plainTable(rows, columns), '', ...lines, ...verdictOf(failures)],
    blocks: [header, markdownTable(rows, columns), ...lines, verdictOf(failures)[0], ...bulletsOf(failures)],
    failures
  };
}
