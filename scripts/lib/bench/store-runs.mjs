import fs from 'node:fs';
import path from 'node:path';
import { usageOf } from './trace-usage.mjs';
import { changedLines, copyTraces, removeKeptDirs, withHiddenResult } from './workspace.mjs';

const tracePathsOf = (aggregate) => (aggregate.cases ?? []).flatMap((entry) => Object.values(entry.arms ?? {}).flat().map((run) => run.tracePath).filter(Boolean));

function measuredRun({ name, arm, run, caseDir, traceFields }) {
  const usage = withHiddenResult(usageOf(name, arm, run, traceFields), caseDir, run.tracePath);
  return { ...usage, ...changedLines(run.tracePath) };
}

function writeUsage(outputDir, meta, runs) {
  const usagePath = path.join(outputDir, 'usage.json');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(usagePath, `${JSON.stringify({ meta, runs }, null, 2)}\n`);
  console.log(`wrote ${usagePath}`);
  return usagePath;
}

export function storeRuns(calls, { outputDir, meta, aggregates, isKeepingTraces, temporaryDirs }) {
  const measured = calls.map((call) => ({ ...call, tracePath: call.run.tracePath, usage: measuredRun(call) }));
  const usagePath = writeUsage(outputDir, meta, measured.map(({ usage }) => usage));
  const traced = measured.filter(({ tracePath }) => tracePath);
  const unread = new Set(traced.filter(({ usage }) => usage.note === 'no trace').map(({ tracePath }) => tracePath));
  copyTraces(traced.map(({ traceName, tracePath, usage }) => ({ name: traceName, tracePath, passed: usage.passed === true })), path.join(outputDir, 'traces'), !isKeepingTraces);
  removeKeptDirs(aggregates.flatMap(tracePathsOf).filter((tracePath) => !unread.has(tracePath)));
  for (const dir of temporaryDirs) fs.rmSync(dir, { recursive: true, force: true });
  return usagePath;
}
