import process from 'node:process';
import { GROUPED_ARMS } from './lib/bench/arms.mjs';
import { delegateCases, findCases } from './lib/bench/cases.mjs';
import { printCompare } from './lib/bench/compare.mjs';
import { parseArgs } from './lib/bench/options.mjs';
import { printInterleavedPlan, printLeadsPlan, printPlan } from './lib/bench/plan.mjs';
import { regrade } from './lib/bench/regrade.mjs';
import { printReport } from './lib/bench/report.mjs';
import { runBench, runGrouped } from './lib/bench/run.mjs';

const PLANS = { interleaved: printInterleavedPlan, leads: printLeadsPlan };

async function runOrPlan(argv) {
  const options = parseArgs(argv);
  const isGrouped = GROUPED_ARMS.has(options.arm);
  const cases = isGrouped ? delegateCases(options) : findCases(options);
  if (!options.yes || options.dryRun) return (PLANS[options.arm] ?? printPlan)(options, cases);
  return printReport([await (isGrouped ? runGrouped : runBench)(options, cases)]);
}

const COMMANDS = { report: printReport, regrade, compare: printCompare, run: runOrPlan };
const [command, ...rest] = process.argv.slice(2);
await (Object.hasOwn(COMMANDS, command ?? '') ? COMMANDS[command](rest) : runOrPlan(process.argv.slice(2)));
