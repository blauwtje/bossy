import { baseOf, CONTROL_LINE, evalsOneArm, INTERLEAVED_ARMS, isPluginless, LEAD_ARMS, leadStarts } from './arms.mjs';
import { BARE_PRICE_FACTORS, interleavedEstimate, leadsEstimate, pastRunCost } from './estimates.mjs';
import { evalArgs } from './eval-args.mjs';

function estimateNote(estimate, cap) {
  if (estimate === undefined) return `cost unknown, bounded by the $${cap} cap`;
  const amount = `estimated $${estimate.toFixed(2)} at list prices`;
  return estimate > Number(cap) ? `${amount}, above the $${cap} cap, so it will stop early with partial results` : amount;
}

const runNotice = (total, cap) => `Add --yes to run it: it costs model usage on your account, ${estimateNote(total, cap)}.`;

export function printPlan(options, cases) {
  const runs = Number(options.runs);
  const arms = evalsOneArm(options) ? 1 : 2;
  const target = isPluginless(options) ? '<temp copy of the cases without the plugin>' : null;
  const total = cases.length * arms * runs;
  const scope = { both: 'both arms', bossy: 'the bossy arm only', bare: 'the bare arm only', passive: 'the passive arm only', 'bare-passive': 'the bare and passive arms' }[options.arm];
  console.log(`Start: ${options.model} ${options.effort} in ${scope}`);
  const pairs = [...new Set(cases.map(baseOf))];
  console.log(`Pairs in ${options['eval-dir']}: ${pairs.join(', ')} (${cases.length} case folders)`);
  console.log(`${cases.length} cases x ${arms} arm${arms === 1 ? '' : 's'} x ${runs} runs = ${total} agent runs, ${arms === 1 || options.arm === 'bare-passive' ? total : total / 2} used by the report`);
  console.log(`Jobs: ${options.jobs} at once`);
  console.log(`Cost cap: --max-cost-usd ${options['max-cost-usd']} (the eval stops there and reports partial results)`);
  console.log(`Time cap: --max-minutes ${options['max-minutes']} (the eval is killed there)`);
  console.log(`Command: ${options.skillEffort ? '' : `CLAUDE_CODE_EFFORT_LEVEL=${options.effort} `}claude ${evalArgs(options, `${options['eval-dir']}/results/<UTC time>-${options.model}-${options.effort}`, target).join(' ')}`);
  const past = pastRunCost(options);
  if (past !== undefined) console.log(`Estimate from: ${past.file} (${total} agent runs x $${past.perRun.toFixed(4)} mean cost per run)`);
  console.log(runNotice(past && total * past.perRun, options['max-cost-usd']));
}

function printRunCounts(options, cases, arms) {
  const runs = Number(options.runs);
  console.log(`Cases tagged delegate in ${options['eval-dir']}: ${cases.join(', ')}`);
  console.log(`${cases.length} tasks x ${arms.length} arms x ${runs} runs = ${cases.length * arms.length * runs} runs: ${arms.map((arm) => `${cases.length * runs} ${arm}`).join(', ')}`);
}

function printGroupCaps(options) {
  console.log(`Cost cap: --max-cost-usd ${options['max-cost-usd']} (summed over the calls; no new group starts past it)`);
  console.log(`Time cap: --max-minutes ${options['max-minutes']} (every running group is killed there)`);
}

export function printInterleavedPlan(options, cases) {
  const cap = Number(options['max-cost-usd']);
  console.log(`Start: ${options.model}, bare, control and bossy at ${options.effort}; the three arms of each case and run start together`);
  printRunCounts(options, cases, INTERLEAVED_ARMS);
  console.log(`Control: the bare prompt plus the line "${CONTROL_LINE}", with Agent added to its allowed tools`);
  printGroupCaps(options);
  const estimate = interleavedEstimate(options, cases);
  for (const line of estimate?.assumptions ?? []) console.log(`Assumption: ${line}`);
  if (estimate !== undefined && estimate.total > cap && cases.length > 2) {
    const cheapest = [...estimate.perRun].sort((a, b) => a.cost - b.cost).slice(0, 2).map(({ name }) => name).sort();
    console.log(`Above the $${cap} cap: add --case ${cheapest.join(',')} to drop to 2 tasks`);
  }
  console.log(runNotice(estimate?.total, options['max-cost-usd']));
}

export function printLeadsPlan(options, cases) {
  console.log(`Start: ${leadStarts(LEAD_ARMS)}; the arms of each case and run start together`);
  printRunCounts(options, cases, Object.keys(LEAD_ARMS));
  printGroupCaps(options);
  const { file, total } = leadsEstimate(options, cases);
  const atBare = Object.keys(BARE_PRICE_FACTORS).filter((arm) => BARE_PRICE_FACTORS[arm] === 1);
  console.log(`Estimate from: ${file} (the stored bare and bossy runs of each case)`);
  console.log(`Assumption: ${atBare.join(', ')} are priced at the bare cost of the case in ${file}`);
  console.log(runNotice(total, options['max-cost-usd']));
}
