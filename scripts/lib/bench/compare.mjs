import { bootstrapInterval, BOOTSTRAPS, mean, present, signTest } from '../stats.mjs';
import { costPerPassingRun, intervalText, markdownTable, money, passText, plainTable, publish, unique } from './cells.mjs';
import { fail } from './fail.mjs';
import { readUsage, unknownCasesLine } from './usage-files.mjs';

const COMPARE_USAGE = 'usage: node scripts/bench.mjs compare --base <usage.json>... --candidate <usage.json>... [--arm bossy|passive|bare] [--cleared <case>...] [--markdown <file>]';
const MIN_DECISIVE = 6;

function parseCompareArgs(argv) {
  const lists = { '--base': [], '--candidate': [], '--cleared': [] };
  const single = { '--arm': 'bossy', '--markdown': null };
  let current = null;
  for (const argument of argv) {
    if (Object.hasOwn(lists, argument) || Object.hasOwn(single, argument)) {
      current = argument;
      if (Object.hasOwn(single, argument)) single[argument] = undefined;
    } else if (argument.startsWith('--')) fail(`unknown option ${argument}\n${COMPARE_USAGE}`);
    else if (current === null) fail(COMPARE_USAGE);
    else if (Object.hasOwn(lists, current)) lists[current].push(argument);
    else if (single[current] === undefined) single[current] = argument;
    else fail(`${current} takes one value\n${COMPARE_USAGE}`);
  }
  if (Object.values(single).includes(undefined)) fail(COMPARE_USAGE);
  if (lists['--base'].length === 0 || lists['--candidate'].length === 0) fail(COMPARE_USAGE);
  if (!['bossy', 'passive', 'bare'].includes(single['--arm'])) fail(`--arm must be bossy, passive or bare\n${COMPARE_USAGE}`);
  return { base: lists['--base'], candidate: lists['--candidate'], cleared: lists['--cleared'], arm: single['--arm'], markdown: single['--markdown'] };
}

function readSide(files, arm) {
  const { runs, metas } = readUsage(files);
  return { files, runs: runs.filter((entry) => entry.arm === arm), metas };
}

function sharedCaseNames(base, candidate, arm) {
  const namesIn = (side) => [...new Set(side.runs.map((entry) => entry.case))];
  const [baseNames, candidateNames] = [namesIn(base), namesIn(candidate)];
  if (baseNames.length === 0 || candidateNames.length === 0) fail(`no ${arm} runs on the ${baseNames.length === 0 ? 'base' : 'candidate'} side`);
  const lacking = [...baseNames.filter((name) => !candidateNames.includes(name)).map((name) => `${name} (not in the candidate)`), ...candidateNames.filter((name) => !baseNames.includes(name)).map((name) => `${name} (not in the base)`)];
  if (lacking.length > 0) fail(`the sides do not hold the same cases: ${lacking.join(', ')}`);
  return baseNames.sort();
}

function comparedCases(names, base, candidate, cleared) {
  const passing = (runs) => runs.filter((entry) => entry.passed).length;
  return names.map((name) => {
    const [own, other] = [base, candidate].map((side) => side.runs.filter((entry) => entry.case === name));
    return { name, base: own, candidate: other, isWorse: passing(other) * own.length < passing(own) * other.length, isCleared: cleared.includes(name) };
  });
}

function sideRatios(cases, read) {
  const measured = cases.map((entry) => ({ name: entry.name, one: read(entry.base), two: read(entry.candidate) }));
  const isPriced = ({ one, two }) => present(one) && present(two) && one > 0 && two > 0;
  return { ratios: measured.filter(isPriced).map(({ one, two }) => two / one), left: measured.filter((entry) => !isPriced(entry)).map(({ name }) => name) };
}

const costPerRun = (runs) => mean(runs.map((entry) => entry.costUsd));

function costDuel(cases) {
  const prices = cases.map((entry) => [costPerPassingRun(entry.base), costPerPassingRun(entry.candidate)]);
  const decisive = prices.filter(([one, two]) => present(one) && present(two) && one !== two);
  const candidateWins = decisive.filter(([one, two]) => two < one).length;
  const baseWins = decisive.length - candidateWins;
  const p = signTest(candidateWins, baseWins);
  return { decisive: decisive.length, candidateWins, baseWins, p, counts: decisive.length >= MIN_DECISIVE && p < 0.05 };
}

function compareVerdict(cases, ratios, duel) {
  const [low, high] = ratios.length === 0 ? [null, null] : bootstrapInterval(ratios);
  const worse = cases.filter((entry) => entry.isWorse && !entry.isCleared).map((entry) => entry.name);
  const reasons = [];
  if (worse.length > 0) reasons.push(`worse cases: ${worse.join(', ')}`);
  if (low !== null && low > 1) reasons.push('the interval lies wholly above 1');
  if (duel.counts && duel.baseWins > duel.candidateWins) reasons.push('the sign test favours the base');
  if (reasons.length > 0) return `VERDICT: WORSE (${reasons.join('; ')})`;
  const isAhead = (high !== null && high < 1) || (duel.counts && duel.candidateWins > duel.baseWins);
  return isAhead ? 'VERDICT: BEATS' : 'VERDICT: NOT WORSE';
}

const caseTable = (cases) => ({
  columns: ['Case', 'Base passes', 'Candidate passes', 'Base cost per run', 'Candidate cost per run', ''],
  rows: cases.map((entry) => [entry.name, passText(entry.base), passText(entry.candidate), money(costPerRun(entry.base)), money(costPerRun(entry.candidate)), entry.isCleared ? 'cleared' : entry.isWorse ? 'worse' : ''])
});

const sideTable = (sides) => ({
  columns: ['Side', 'Runs', 'Passes', 'Cost per run', 'Cost per passing run'],
  rows: sides.map(([label, { runs }]) => [label, String(runs.length), String(runs.filter((entry) => entry.passed).length), money(costPerRun(runs)), money(costPerPassingRun(runs))])
});

function compareLines(cases, passing, duel) {
  const running = sideRatios(cases, costPerRun);
  const leftOut = (ratio, reason, names) => (names.length > 0 ? [`Left out of the ${ratio} ratio (${reason}): ${names.join(', ')}`] : []);
  return [
    `Cost per passing run, candidate / base: ${intervalText(passing.ratios)} (95% bootstrap over cases, seed 1, ${BOOTSTRAPS} resamples)`,
    ...leftOut('cost per passing run', 'no pass on a side', passing.left),
    `Cost per run, candidate / base: ${intervalText(running.ratios)}`,
    ...leftOut('cost per run', 'no cost data', running.left),
    `Sign test on cost per passing run: candidate wins ${duel.candidateWins}, base wins ${duel.baseWins}, ${duel.decisive} decisive cases${duel.decisive < MIN_DECISIVE ? ` (counts from ${MIN_DECISIVE})` : ''}, p = ${Number(duel.p.toPrecision(3))}`
  ];
}

export function printCompare(argv) {
  const options = parseCompareArgs(argv);
  const [base, candidate] = [options.base, options.candidate].map((files) => readSide(files, options.arm));
  const unknownCases = unknownCasesLine([...base.metas, ...candidate.metas]);
  const names = sharedCaseNames(base, candidate, options.arm);
  const notCases = options.cleared.filter((name) => !names.includes(name));
  if (notCases.length > 0) fail(`--cleared names no case: ${notCases.join(', ')}`);

  const cases = comparedCases(names, base, candidate, options.cleared);
  const passing = sideRatios(cases, costPerPassingRun);
  const duel = costDuel(cases);
  const verdict = compareVerdict(cases, passing.ratios, duel);
  const about = ({ files, metas }) => `${files.length} file(s), ${unique(metas.map((meta) => `claude ${meta.claudeVersion}, ${meta.date}`))}`;
  const header = `Compare ${options.arm} arm, base: ${about(base)}; candidate: ${about(candidate)}`;
  const [perCase, perSide] = [caseTable(cases), sideTable([['base', base], ['candidate', candidate]])];
  const lines = [...compareLines(cases, passing, duel), ...unknownCases];
  publish(
    [header, plainTable(perCase.rows, perCase.columns), `\n${plainTable(perSide.rows, perSide.columns)}\n`, ...lines],
    [header, markdownTable(perCase.rows, perCase.columns), markdownTable(perSide.rows, perSide.columns), ...lines, verdict],
    options.markdown
  );
  console.log(verdict);
}
