import { mean, median, present, sum } from '../stats.mjs';
import { baseOf, SUFFIX } from './arms.mjs';
import { bulletsOf, callCell, costPerPassingRun, handOffCell, intervalText, lineCell, markdownTable, passText, plainTable, unique, verdictOf, versionText } from './cells.mjs';
import { unknownCasesLine } from './usage-files.mjs';

const MIN_COST_SAVED = 20;
const MAX_REPLY_TOKENS = 2000;
const RATIO_COLUMNS = ['Case', 'Cost', 'Total tokens', 'Output tokens', 'Turns', 'Time'];
const LINE_TITLE = 'Median lines per run since the scaffold commit, added (+) and removed (-)';
const CALL_TITLE = 'Agent calls of the lead and Bash calls of plugin scripts, summed over the runs';
const HAND_OFF_TITLE = 'Failed proofs of the lead before its first bossy:builder call, and that call\'s model, per run';

const RATIO_METRICS = [
  (run) => run.costUsd,
  (run) => run.tokens?.total,
  (run) => run.tokens?.output,
  (run) => run.turns,
  (run) => run.seconds
];

const columnsOf = (treated) => ['Case', 'Tokens saved', 'Senior tokens saved', 'Time saved', 'Cost saved', 'Passes bare', `Passes ${treated}`, 'Largest worker reply'];
const ratioTitle = (treated) => `Median of runs per case, bare / ${treated} = ${treated}-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)`;
const isComplete = ({ bare, bossy }) => bare.length > 0 && bossy.length > 0;
const sideOf = (arm) => (arm === 'bare' ? 'bare' : 'bossy');

function sides(runs, listed, treated) {
  const bases = [...new Set([...runs.map((run) => baseOf(run.case)), ...listed.map(baseOf)])].sort();
  return bases.map((base) => ({
    base,
    bare: runs.filter((run) => run.case === base && run.arm === 'bare'),
    bossy: runs.filter((run) => run.case === (treated === 'passive' ? base : base + SUFFIX) && run.arm === treated)
  }));
}

function means(runs) {
  return {
    tokens: mean(runs.map((run) => run.tokens?.total)),
    senior: mean(runs.map((run) => run.seniorTokens)),
    seconds: mean(runs.map((run) => run.seconds)),
    cost: mean(runs.map((run) => run.costUsd))
  };
}

function passCounts(bare, bossy) {
  return {
    bare: bare.filter((run) => run.passed).length,
    bareRuns: bare.length,
    bossy: bossy.filter((run) => run.passed).length,
    bossyRuns: bossy.length
  };
}

const measuredPair = (pair) => ({ ...pair, passes: passCounts(pair.bare, pair.bossy), reply: Math.max(0, ...pair.bossy.map((run) => run.maxReplyTokens)) });

const saved = (percent) => {
  if (percent === undefined) return 'no data';
  if (percent === null) return 'n/a';
  return percent < 0 ? `${-percent}% more` : `${percent}% saved`;
};

const savedPercent = (bare, bossy) => {
  if (!present(bare) || !present(bossy)) return undefined;
  return bare === 0 ? null : Math.round((1 - bossy / bare) * 100);
};

function row(name, bare, bossy, passes, reply) {
  return [
    name,
    saved(savedPercent(bare.tokens, bossy.tokens)),
    saved(savedPercent(bare.senior, bossy.senior)),
    saved(savedPercent(bare.seconds, bossy.seconds)),
    saved(savedPercent(bare.cost, bossy.cost)),
    `${passes.bare} of ${passes.bareRuns}`,
    `${passes.bossy} of ${passes.bossyRuns}`,
    String(reply)
  ];
}

function oneArmResult(pairs, treated, onlyArm) {
  const gap = 'no runs';
  const missing = onlyArm === 'bare' ? treated : 'bare';
  return {
    rows: pairs.map(({ base, bare, bossy }) => [base, gap, gap, gap, gap, ...(onlyArm === 'bare' ? [passText(bare), gap] : [gap, passText(bossy)]), gap]),
    failures: [`no ${missing} runs in these files: pair them with a ${missing} usage.json`]
  };
}

function pairFailures({ base, bare, bossy }, treated, stopped) {
  const missing = [];
  if (bare.length === 0) missing.push(`${base}: no bare runs (case ${base})${stopped}`);
  if (bossy.length === 0) missing.push(`${base}: no ${treated} runs (case ${treated === 'passive' ? base : base + SUFFIX})${stopped}`);
  if (missing.length > 0) return missing;
  const passes = passCounts(bare, bossy);
  if (passes.bossy * passes.bareRuns >= passes.bare * passes.bossyRuns) return [];
  return [`${base}: ${treated} passes ${passText(bossy)} against ${passText(bare)} bare`];
}

function pooledPairs(complete) {
  const pooledMeans = (side) => Object.fromEntries(['tokens', 'senior', 'seconds', 'cost'].map((key) => [key, sum(complete.map((entry) => means(entry[side])[key]))]));
  return {
    bare: pooledMeans('bare'),
    bossy: pooledMeans('bossy'),
    passes: Object.fromEntries(['bare', 'bareRuns', 'bossy', 'bossyRuns'].map((key) => [key, sum(complete.map((entry) => entry.passes[key]))])),
    reply: Math.max(...complete.map((entry) => entry.reply))
  };
}

function pooledFailures({ bare, bossy, reply }, treated) {
  const failures = [];
  const costSaved = savedPercent(bare.cost, bossy.cost);
  if (costSaved === undefined) failures.push('pooled cost saved: no data');
  else if (treated === 'bossy' && (costSaved === null || costSaved < MIN_COST_SAVED)) failures.push(`pooled cost saved is ${costSaved ?? 'n/a'}%, below ${MIN_COST_SAVED}%`);
  for (const [key, label] of [['tokens', 'tokens'], ['senior', 'senior tokens'], ['seconds', 'time']]) {
    if (savedPercent(bare[key], bossy[key]) === undefined) failures.push(`pooled ${label} saved: no data`);
  }
  if (treated === 'bossy' && reply > MAX_REPLY_TOKENS) failures.push(`largest worker reply is ${reply} tokens, above ${MAX_REPLY_TOKENS}`);
  return failures;
}

function pairedResult(pairs, complete, treated, metas) {
  const stopped = metas.some((meta) => meta.evalStatus === 2) ? ': cost cap stopped the run' : '';
  const filled = new Map(complete.map((entry) => [entry.base, row(entry.base, means(entry.bare), means(entry.bossy), entry.passes, entry.reply)]));
  const rows = pairs.map(({ base }) => filled.get(base) ?? [base, ...Array(columnsOf(treated).length - 1).fill('no runs')]);
  const failures = pairs.flatMap((pair) => pairFailures(pair, treated, stopped));
  if (complete.length === 0) return { rows, failures };
  const pooled = pooledPairs(complete);
  return { rows: [...rows, row('pooled', pooled.bare, pooled.bossy, pooled.passes, pooled.reply)], failures: [...failures, ...pooledFailures(pooled, treated)] };
}

function startText(metas, treated, onlyArm) {
  const startOf = (arm) => {
    const own = metas.filter((meta) => meta.arms.has(arm));
    return own.length === 0 ? null : `${unique(own.map((meta) => meta.startModel))} ${unique(own.map((meta) => meta.effort))}`;
  };
  if (onlyArm) return `${startOf(onlyArm)} in the ${onlyArm} arm only.`;
  const [bareStart, treatedStart] = [startOf('bare'), startOf(treated)];
  if (bareStart !== null && treatedStart !== null && bareStart !== treatedStart) return `bare ${bareStart}, ${treated} ${treatedStart}.`;
  return `${unique(metas.map((meta) => meta.startModel))} ${unique(metas.map((meta) => meta.effort))} in both arms.`;
}

function runsText(counted, treated, onlyArm) {
  const lengthsOf = (arms) => [...new Set(counted.flatMap((pair) => arms.map((arm) => pair[arm].length)))];
  const [bareRuns, treatedRuns] = [lengthsOf(['bare']), lengthsOf(['bossy'])];
  if (!onlyArm && bareRuns.length === 1 && treatedRuns.length === 1 && bareRuns[0] !== treatedRuns[0]) return `bare ${bareRuns[0]}, ${treated} ${treatedRuns[0]} runs per case`;
  const arms = onlyArm ? [sideOf(onlyArm)] : ['bare', 'bossy'];
  return `${lengthsOf(arms).sort((a, b) => a - b).join(', ')} runs per arm`;
}

function headerOf(counted, metas, treated, onlyArm) {
  const leads = counted.flatMap((pair) => pair[sideOf(onlyArm ?? treated)]);
  return [
    `Start: ${startText(metas, treated, onlyArm)}`,
    ...(onlyArm === 'bare' || treated === 'passive' ? [] : [`bossy lead: ${unique(leads.map((run) => run.leadModel))}.`]),
    `${counted.length} cases, ${runsText(counted, treated, onlyArm)}, ${versionText(metas)}`
  ].join(' ');
}

function perPassingRunLine(complete, treated) {
  const percent = savedPercent(costPerPassingRun(complete.flatMap((entry) => entry.bare)), costPerPassingRun(complete.flatMap((entry) => entry.bossy)));
  return typeof percent === 'number' ? `Cost per passing run: ${treated} ${Math.abs(percent)}% ${percent < 0 ? 'more' : 'less'} than bare` : 'Cost per passing run: no data';
}

const shown = (value) => String(Number(value.toPrecision(3)));

function ratioRows(complete) {
  const cells = complete.map(() => []);
  const summary = [];
  for (const read of RATIO_METRICS) {
    const ratios = [];
    complete.forEach((entry, index) => {
      const bare = entry.bare.map(read);
      const bossy = entry.bossy.map(read);
      if (!bare.every(present) || !bossy.every(present)) return cells[index].push('no data');
      const [bareMedian, bossyMedian] = [median(bare), median(bossy)];
      if (!(bareMedian > 0) || !(bossyMedian > 0)) return cells[index].push(`${shown(bareMedian)} / ${shown(bossyMedian)} = n/a`);
      ratios.push(bossyMedian / bareMedian);
      return cells[index].push(`${shown(bareMedian)} / ${shown(bossyMedian)} = ${(bossyMedian / bareMedian).toFixed(2)}x`);
    });
    summary.push(intervalText(ratios));
  }
  return [...complete.map((entry, index) => [entry.base, ...cells[index]]), ['geometric mean', ...summary]];
}

function detailTables(pairs, treated) {
  const lines = { title: LINE_TITLE, columns: ['Case', 'Lines bare', `Lines ${treated}`], rows: pairs.map(({ base, bare, bossy }) => [base, lineCell(bare), lineCell(bossy)]) };
  const calls = {
    title: CALL_TITLE,
    columns: ['Case', 'Agent calls bare', `Agent calls ${treated}`, 'Script calls bare', `Script calls ${treated}`],
    rows: pairs.map(({ base, bare, bossy }) => [base, ...['agentCalls', 'bossyScriptCalls'].flatMap((key) => [callCell(bare, key), callCell(bossy, key)])])
  };
  if (!pairs.some(({ bossy }) => bossy.some((run) => run.handOff))) return [lines, calls];
  return [lines, calls, { title: HAND_OFF_TITLE, columns: ['Case', 'Hand-off'], rows: pairs.map(({ base, bossy }) => [base, handOffCell(bossy)]) }];
}

export function pairReport(allRuns, metas) {
  const treated = metas.map((meta) => [...meta.arms].find((arm) => arm !== 'bare')).filter(Boolean).at(-1) ?? 'bossy';
  const runs = allRuns.filter((run) => run.arm === 'bare' || run.arm === treated);
  const unknownCases = unknownCasesLine(metas);
  const columns = columnsOf(treated);
  const pairs = sides(runs, metas.flatMap((meta) => (Array.isArray(meta.cases) ? meta.cases : [])), treated);
  const armsPresent = [...new Set(runs.map((run) => run.arm))];
  const onlyArm = armsPresent.length === 1 ? armsPresent[0] : null;
  const complete = pairs.filter(isComplete).map(measuredPair);
  const counted = onlyArm ? pairs.filter((pair) => pair[sideOf(onlyArm)].length > 0) : complete;
  const { rows, failures } = onlyArm ? oneArmResult(pairs, treated, onlyArm) : pairedResult(pairs, complete, treated, metas);

  const header = headerOf(counted, metas, treated, onlyArm);
  const notes = [...(complete.length > 0 ? [perPassingRunLine(complete, treated)] : []), ...unknownCases];
  const ratios = complete.length > 0 ? [{ title: ratioTitle(treated), columns: RATIO_COLUMNS, rows: ratioRows(complete) }] : [];
  const tables = [...ratios, ...detailTables(pairs, treated)];
  const plainTables = tables.map((table) => `${table.title}\n${plainTable(table.rows, table.columns)}\n`);
  return {
    lines: [header, plainTable(rows, columns), ...notes.map((note) => `\n${note}`), ...(ratios.length > 0 ? [''] : []), ...plainTables, ...verdictOf(failures)],
    blocks: [header, markdownTable(rows, columns), ...notes, ...tables.flatMap((table) => [table.title, markdownTable(table.rows, table.columns)]), verdictOf(failures)[0], ...bulletsOf(failures)],
    failures
  };
}
