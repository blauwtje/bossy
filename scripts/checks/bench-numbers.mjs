import fs from 'node:fs';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { signTest } from '../lib/stats.mjs';

const RESULTS_FILE = 'evals-cost/RESULTS.md';
const SONNET_FILE = 'evals-cost/RESULTS-sonnet.md';
const TARGET_FILES = [
  'README.md',
  'site/index.html',
  'site/llms.txt',
  'site/bench-savings.svg',
  'site/demo.svg',
  'evals-cost/README.md'
];
const BAR_FULL_WIDTH = 210;
const BAR_TOLERANCE = 0.1;
const MIN_DECISIVE_CASES = 6;
const SIGN_TEST_LIMIT = 0.05;
const NO_DIFFERENCE_CLAIM = /too few (?:tasks differ )?to call a difference/g;
const SIDE_BY_SIDE_PASS_RATES = [
  /\b\d+%\s+(?:vs\.?|against|versus)\s+\d+%/g,
  /bossy \d+% \([^)]*\), Claude Code alone \d+%/g
];
const COST_SAVING_CLAIM = /<h3>\d+% cheaper<\/h3>|^- \d+% cheaper\.$|cost \d+% lower|\d+% cheaper than Claude Code alone on \d+ eval cases/m;
const PASSIVE_HEADING = '## Passive arm';
const RUNS_EACH = /(bossy \d+, Claude \d+ runs each|\d+ runs each)/g;

function parsePassPercent(cell) {
  const match = /^(\d+)\s+of\s+(\d+)$/.exec(cell);
  if (!match || Number(match[2]) === 0) return null;
  return Math.round((Number(match[1]) / Number(match[2])) * 100);
}

function parsePercent(cell, suffix) {
  const match = new RegExp(`^(\\d+)%\\s+${suffix}$`).exec(cell);
  return match ? Number(match[1]) : null;
}

function parseSignedCost(cell) {
  const more = parsePercent(cell, 'more');
  if (more !== null) return more;
  const saved = parsePercent(cell, 'saved');
  return saved === null ? null : -saved;
}

const describeCost = (signed) => `${Math.abs(signed)}% ${signed < 0 ? 'less' : 'more'}`;

function parseTableRows(lines) {
  const rows = new Map();
  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length >= 2 && cells[0] !== 'Case' && !cells[0].startsWith('-') && !rows.has(cells[0])) {
      rows.set(cells[0], cells);
    }
  }
  return rows;
}

function parseCaseRows(rows) {
  return [...rows.entries()].filter(([name, cells]) => name !== 'pooled' && cells.length >= 8).map(([, cells]) => cells);
}

function isFullPass(cell) {
  const [passed, total] = cell.split(' of ').map(Number);
  return total > 0 && passed === total;
}

const PASS_CELL = /^(\d+) of (\d+)$/;

function comparePassRates(bareCell, bossyCell) {
  const bare = PASS_CELL.exec(bareCell);
  const bossy = PASS_CELL.exec(bossyCell);
  if (!bare || !bossy) return null;
  return Math.sign(Number(bossy[1]) * Number(bare[2]) - Number(bare[1]) * Number(bossy[2]));
}

function parseResults(text) {
  const header = /(\d+)\s+cases,\s+(?:(\d+)\s+runs per arm|bare (\d+), bossy (\d+) runs per case)/.exec(text);
  if (!header) return null;
  const rows = parseTableRows(text.split('\n'));
  const pooled = rows.get('pooled');
  const geo = rows.get('geometric mean');
  if (!pooled || pooled.length < 7 || !geo || geo.length < 6) return null;
  const timeCi = /\[([\d.]+),\s*([\d.]+)\]/.exec(geo[5]);
  const costCi = /\[([\d.]+),\s*([\d.]+)\]/.exec(geo[1]);
  if (!timeCi || !costCi) return null;
  const largeFindCost = /^\| large-find-callers \| ([\d.]+) \/ ([\d.]+) = /m.exec(text);
  if (!largeFindCost) return null;
  const costPerPassing = /^Cost per passing run: bossy (\d+)% less than bare$/m.exec(text);
  if (!costPerPassing) return null;
  const caseRows = parseCaseRows(rows);
  const passComparisons = caseRows.map((cells) => comparePassRates(cells[5], cells[6]));
  const values = {
    cases: Number(header[1]),
    cheaperTasks: caseRows.filter((cells) => parsePercent(cells[4], 'saved') !== null).length,
    fullPassTasks: caseRows.filter((cells) => isFullPass(cells[6])).length,
    noWorkerTasks: caseRows.filter((cells) => cells[7] === '0').length,
    bareRuns: Number(header[2] ?? header[3]),
    runsEach: header[2] ? `${header[2]} runs each` : `bossy ${header[4]}, Claude ${header[3]} runs each`,
    tokensMore: parsePercent(pooled[1], 'more'),
    seniorSaved: parsePercent(pooled[2], 'saved'),
    costSaved: parsePercent(pooled[4], 'saved'),
    costPerPassingLess: Number(costPerPassing[1]),
    barePasses: pooled[5],
    bossyPasses: pooled[6],
    barePassPct: parsePassPercent(pooled[5]),
    bossyPassPct: parsePassPercent(pooled[6]),
    smallRename: parsePercent(rows.get('small-rename')?.[4] ?? '', 'saved'),
    largeFind: parsePercent(rows.get('large-find-callers')?.[4] ?? '', 'saved'),
    largeRename: parsePercent(rows.get('large-rename-option')?.[4] ?? '', 'saved'),
    fixSort: parseSignedCost(rows.get('fix-sort-diagnosis')?.[4] ?? ''),
    fixPagination: parseSignedCost(rows.get('fix-pagination-bug')?.[4] ?? ''),
    largeFindBareCost: Number(largeFindCost[1]).toFixed(2),
    largeFindBossyCost: Number(largeFindCost[2]).toFixed(2),
    passWins: passComparisons.includes(null) ? null : passComparisons.filter((sign) => sign > 0).length,
    passLosses: passComparisons.includes(null) ? null : passComparisons.filter((sign) => sign < 0).length,
    costUpper: Number(costCi[2]),
    timeCrossesOne: Number(timeCi[1]) <= 1 && Number(timeCi[2]) >= 1
  };
  if (Object.values(values).some((entry) => entry === null)) return null;
  values.unknownBugCosts = [values.fixSort, values.fixPagination].sort((left, right) => left - right);
  return values;
}

function parsePassiveSection(text) {
  const start = text.indexOf(PASSIVE_HEADING);
  if (start < 0) return null;
  const section = text.slice(start);
  const pooled = parseTableRows(section.split('\n')).get('pooled');
  const costPerPassing = /^Cost per passing run: passive (\d+)% less than bare$/m.exec(section);
  if (!pooled || pooled.length < 7 || !costPerPassing) return null;
  return { passiveBarePasses: pooled[5], passivePasses: pooled[6], passiveCostPerPassingLess: Number(costPerPassing[1]) };
}

function parseSonnetResults(text) {
  const pooled = parseTableRows(text.split('\n')).get('pooled');
  const costPerPassing = /^Cost per passing run: bossy (\d+)% less than bare$/m.exec(text);
  const testRuns = /Of the (\d+) runs whose case checks for a passing test run after the edit \(\d+ cases\), bare Sonnet showed one in (\d+) and bossy in (\d+)\./.exec(text);
  const passive = parsePassiveSection(text);
  if (!pooled || pooled.length < 7 || !costPerPassing || !testRuns || !passive) return null;
  const values = {
    sonnetCostMore: parsePercent(pooled[4], 'more'),
    sonnetTokensMore: parsePercent(pooled[1], 'more'),
    sonnetBarePasses: pooled[5],
    sonnetCostPerPassingLess: Number(costPerPassing[1]),
    sonnetTestRuns: Number(testRuns[1]),
    sonnetBareTestRuns: Number(testRuns[2]),
    sonnetBossyTestRuns: Number(testRuns[3]),
    ...passive
  };
  return Object.values(values).some((entry) => entry === null) ? null : values;
}

function checkMatches(text, rules) {
  const errors = [];
  for (const { pattern, expected, label } of rules) {
    const matches = [...text.matchAll(pattern)];
    if (matches.length === 0) {
      errors.push(`missing ${label} (expected ${expected.join(', ')})`);
      continue;
    }
    for (const match of matches) {
      const actual = match.slice(1);
      if (actual.some((value, index) => value !== String(expected[index]))) {
        errors.push(`${label} says ${actual.join(', ')} instead of ${expected.join(', ')}`);
      }
    }
  }
  return errors;
}

function failedRuns(passes) {
  const [passed, total] = passes.split(' of ').map(Number);
  return [total - passed, total];
}

function checkUnknownBugPair(text, expectedPair) {
  const expected = expectedPair.map(describeCost).join(', ');
  const match = /(?:cost |\| )(\d+)%(?: (more|less))? and (\d+)% (more|less)/.exec(text);
  if (!match) return [`missing unknown-bug costs (expected ${expected})`];
  const sign = (word) => (word === 'less' ? -1 : 1);
  const actual = [sign(match[2] ?? match[4]) * Number(match[1]), sign(match[4]) * Number(match[3])];
  const [low, high] = [...actual].sort((left, right) => left - right);
  if (low === expectedPair[0] && high === expectedPair[1]) return [];
  return [`unknown-bug costs say ${actual.map(describeCost).join(', ')} instead of ${expected}`];
}

function passiveRule(expected) {
  return { pattern: /Passive mode on bare Sonnet: (\d+ of \d+) runs passed every check against (\d+ of \d+), (\d+)% less per passing run/g, expected: [expected.passivePasses, expected.passiveBarePasses, expected.passiveCostPerPassingLess], label: 'passive Sonnet' };
}

function checkReadme(text, expected) {
  const errors = checkMatches(text, [
    { pattern: /(\d+) (?:coding )?tasks\b/g, expected: [expected.cases], label: 'task count' },
    { pattern: RUNS_EACH, expected: [expected.runsEach], label: 'runs per task' },
    { pattern: /small rename itself, (\d+)% cheaper/g, expected: [expected.smallRename], label: 'demo alt small-rename saving' },
    { pattern: /<h3>(\d+)% cheaper<\/h3>than Claude Code/g, expected: [expected.costSaved], label: 'hero cost saved' },
    { pattern: /<h3>(\d+ of \d+) vs (\d+ of \d+)<\/h3>runs passing every check/g, expected: [expected.bossyPasses, expected.barePasses], label: 'hero pass counts' },
    { pattern: /(\d+) of (\d+) tasks differ/g, expected: [expected.passWins + expected.passLosses, expected.cases], label: 'tasks that differ' },
    { pattern: /Claude Code alone · \$(\d+\.\d{2})</g, expected: [expected.largeFindBareCost], label: 'before/after bare cost' },
    { pattern: /bossy · \$(\d+\.\d{2})</g, expected: [expected.largeFindBossyCost], label: 'before/after bossy cost' },
    { pattern: /<h3>(\d+) of (\d+)<\/h3>tasks cheaper/g, expected: [expected.cheaperTasks, expected.cases], label: 'hero cheaper tasks' },
    { pattern: /(\d+)% fewer Opus tokens/g, expected: [expected.seniorSaved], label: 'Opus tokens saved' },
    { pattern: /Every check passed on (\d+) of (\d+) tasks/g, expected: [expected.fullPassTasks, expected.cases], label: 'tasks passing every check' },
    { pattern: /(\d+) of (\d+) tasks needed no worker/g, expected: [expected.noWorkerTasks, expected.cases], label: 'tasks without a worker' },
    { pattern: /passing test after its edit in (\d+) of (\d+) checked runs/g, expected: [expected.sonnetBareTestRuns, expected.sonnetTestRuns], label: 'bare Sonnet passing-test runs' },
    { pattern: /Bare Sonnet passed every check in (\d+ of \d+) runs/g, expected: [expected.sonnetBarePasses], label: 'bare Sonnet passes' },
    { pattern: /(\d+)% less per passing run than bare Sonnet/g, expected: [expected.sonnetCostPerPassingLess], label: 'Sonnet cost per passing run' },
    { pattern: /<h3>(\d+)% cheaper<\/h3>per passing run/g, expected: [expected.costPerPassingLess], label: 'hero cost per passing run' },
    { pattern: /large-find-callers: (\d+)% cheaper/g, expected: [expected.largeFind], label: 'large-find-callers saving' },
    { pattern: /(\d+)% more total tokens than Opus/g, expected: [expected.tokensMore], label: 'total tokens more' },
    { pattern: /bossy costs (\d+)% more/g, expected: [expected.sonnetCostMore], label: 'Sonnet cost more' },
    { pattern: /(\d+)% more tokens than bare Sonnet 5\.5/g, expected: [expected.sonnetTokensMore], label: 'Sonnet tokens more' },
    { pattern: /bossy showed one in (\d+)\b/g, expected: [expected.sonnetBossyTestRuns], label: 'Sonnet passing-test runs' },
    { pattern: /bare Opus: (\d+) of (\d+) \(/g, expected: failedRuns(expected.barePasses), label: 'bare failed runs' },
    { pattern: /bossy: (\d+) of (\d+)\b/g, expected: failedRuns(expected.bossyPasses), label: 'bossy failed runs' },
    passiveRule(expected),
    { pattern: /(\d+)% cheaper on a 12-file rename/g, expected: [expected.largeRename], label: 'large-rename-option saving' }
  ]);
  errors.push(...checkUnknownBugPair(text, expected.unknownBugCosts));
  if (expected.timeCrossesOne && /\btime (?:by \d+%|\d+% (?:saved|faster|less))\b/i.test(text)) {
    errors.push(`claims a time saving while ${RESULTS_FILE} time 95% CI crosses 1.0x; remove the time claim`);
  }
  return errors;
}

function checkClaims(text, expected) {
  const errors = [];
  const decisiveCases = expected.passWins + expected.passLosses;
  const pValue = signTest(expected.passWins, expected.passLosses);
  const isDifferenceShown = decisiveCases >= MIN_DECISIVE_CASES && pValue < SIGN_TEST_LIMIT;
  for (const claim of text.matchAll(NO_DIFFERENCE_CLAIM)) {
    if (isDifferenceShown) errors.push(`"${claim[0]}" contradicts ${RESULTS_FILE}: ${decisiveCases} decisive cases, sign test p = ${pValue}`);
  }
  if (!isDifferenceShown) {
    const reason = decisiveCases < MIN_DECISIVE_CASES
      ? `${decisiveCases} decisive cases, at least ${MIN_DECISIVE_CASES} needed`
      : `sign test p = ${pValue}, below ${SIGN_TEST_LIMIT} needed`;
    for (const claim of SIDE_BY_SIDE_PASS_RATES.flatMap((pattern) => [...text.matchAll(pattern)])) {
      errors.push(`pass-rate claim "${claim[0]}" not shown by ${RESULTS_FILE}: ${reason}; give pass counts instead`);
    }
  }
  if (expected.costUpper >= 1 && COST_SAVING_CLAIM.test(text)) {
    errors.push(`claims a cost saving while ${RESULTS_FILE} cost 95% interval upper end is ${expected.costUpper}x, at least 1.0x; remove the cost claim`);
  }
  return errors;
}

function checkSiteHtml(text, expected) {
  return checkMatches(text, [
    { pattern: /(\d+)% cheaper than Claude Code alone on (\d+) eval cases/g, expected: [expected.costSaved, expected.cases], label: 'meta summary' },
    { pattern: /(\d+) coding tasks, (bossy \d+, Claude \d+ runs each|\d+ runs each): cost (\d+)% lower, runs passing every check (\d+ of \d+) against (\d+ of \d+)/g, expected: [expected.cases, expected.runsEach, expected.costSaved, expected.bossyPasses, expected.barePasses], label: 'chart alt' },
    { pattern: /small rename itself, (\d+)% cheaper/g, expected: [expected.smallRename], label: 'demo alt' }
  ]);
}

function checkLlmsTxt(text, expected) {
  const errors = checkMatches(text, [
    { pattern: /(\d+) cases, (bossy \d+, Claude \d+ runs each|\d+ runs each)/g, expected: [expected.cases, expected.runsEach], label: 'header counts' },
    { pattern: /^- (\d+)% cheaper\.$/gm, expected: [expected.costSaved], label: 'cost saved bullet' },
    { pattern: /^- (\d+)% fewer tokens handled by Opus [\d.]+ \w+; all tokens (\d+)% more/gm, expected: [expected.seniorSaved, expected.tokensMore], label: 'token bullets' },
    { pattern: /bossy (\d+ of \d+), Claude Code alone (\d+ of \d+)\./g, expected: [expected.bossyPasses, expected.barePasses], label: 'pass counts' },
    { pattern: /(\d+) of (\d+) tasks differ/g, expected: [expected.passWins + expected.passLosses, expected.cases], label: 'tasks that differ' },
    { pattern: /(\d+)% cheaper on a question/g, expected: [expected.largeFind], label: 'large-find-callers saving' },
    { pattern: /(\d+)% cheaper on a rename/g, expected: [expected.largeRename], label: 'large-rename-option saving' },
    { pattern: /bossy cost (\d+)% more than bare Sonnet/g, expected: [expected.sonnetCostMore], label: 'Sonnet cost more' },
    passiveRule(expected)
  ]);
  errors.push(...checkUnknownBugPair(text, expected.unknownBugCosts));
  if (expected.timeCrossesOne && /\btime \d+% saved/.test(text)) {
    errors.push(`claims a time saving while ${RESULTS_FILE} time 95% CI crosses 1.0x; remove the time claim`);
  }
  return errors;
}

function checkBar(text, bar) {
  const pattern = new RegExp(`<rect x="${bar.x}" y="${bar.y}" width="([\\d.]+)"[^>]*><text[^>]*>${bar.prefix}(${bar.labelShape})${bar.suffix}</text>`);
  const match = pattern.exec(text);
  if (!match) return [`missing ${bar.label} bar at x=${bar.x} y=${bar.y}`];
  const expectedWidth = (BAR_FULL_WIDTH * bar.widthPct) / 100;
  const errors = [];
  if (Math.abs(Number(match[1]) - expectedWidth) > BAR_TOLERANCE) {
    errors.push(`${bar.label} bar width is ${match[1]}, expected ${expectedWidth.toFixed(1)}`);
  }
  if (match[2] !== String(bar.labelValue)) {
    errors.push(`${bar.label} bar label is ${match[2]}${bar.suffix}, expected ${bar.labelValue}${bar.suffix}`);
  }
  return errors;
}

function checkBenchSvg(text, expected) {
  const errors = checkMatches(text, [
    { pattern: /(\d+) coding tasks, (bossy \d+, Claude \d+ runs each|\d+ runs each): cost (\d+)% lower, runs passing every check (\d+ of \d+) against (\d+ of \d+)/g, expected: [expected.cases, expected.runsEach, expected.costSaved, expected.bossyPasses, expected.barePasses], label: 'aria-label' },
    { pattern: />(\d+) of (\d+) tasks differ:/g, expected: [expected.passWins + expected.passLosses, expected.cases], label: 'tasks that differ' },
    { pattern: /· (\d+) tasks · (bossy \d+, Claude \d+ runs each|\d+ runs each)</g, expected: [expected.cases, expected.runsEach], label: 'subtitle' }
  ]);
  const bars = [
    { x: 104, y: 236, widthPct: 100 - expected.costSaved, labelValue: expected.costSaved, labelShape: '\\d+', label: 'bossy cost', prefix: '−', suffix: '%' },
    { x: 536, y: 184, widthPct: expected.barePassPct, labelValue: expected.barePasses, labelShape: '\\d+ of \\d+', label: 'Claude passes', prefix: '', suffix: '' },
    { x: 536, y: 236, widthPct: expected.bossyPassPct, labelValue: expected.bossyPasses, labelShape: '\\d+ of \\d+', label: 'bossy passes', prefix: '', suffix: '' }
  ];
  return [...errors, ...bars.flatMap((bar) => checkBar(text, bar))];
}

function checkDemoSvg(text, expected) {
  return checkMatches(text, [
    { pattern: />(\d+)% cheaper than Claude on this task</g, expected: [expected.smallRename], label: 'demo task saving' }
  ]);
}

function checkEvalsReadme(text, expected) {
  return checkMatches(text, [
    { pattern: /^- (\d+) cases, (\d+) runs per arm/gm, expected: [expected.cases, expected.bareRuns], label: 'limits counts' },
    { pattern: /(\d+) case folders x 2 arms x (\d+) runs = (\d+) agent runs/g, expected: [expected.cases * 2, expected.bareRuns, expected.cases * 4 * expected.bareRuns], label: 'cost warning formula' },
    { pattern: /bossy cost (\d+)% more than bare Sonnet/g, expected: [expected.sonnetCostMore], label: 'Sonnet cost more' }
  ]);
}

const CHECKERS = {
  'README.md': checkReadme,
  'site/index.html': checkSiteHtml,
  'site/llms.txt': checkLlmsTxt,
  'site/bench-savings.svg': checkBenchSvg,
  'site/demo.svg': checkDemoSvg,
  'evals-cost/README.md': checkEvalsReadme
};

export function checkBenchNumbers(report, repository) {
  const targets = TARGET_FILES.filter((file) => fs.existsSync(repository.join(file)));
  const resultsPath = repository.join(RESULTS_FILE);
  const hasResults = fs.existsSync(resultsPath);
  if (targets.length === 0 && !hasResults) {
    assertNoProblems(report, [], 0, 'bench numbers', 'benchmark numbers match evals-cost/RESULTS.md');
    return;
  }
  if (!hasResults) {
    assertNoProblems(report, [`${RESULTS_FILE} not found: add benchmark results before verifying numbers`], targets.length, 'bench numbers', 'benchmark numbers match evals-cost/RESULTS.md');
    return;
  }
  const sonnetPath = repository.join(SONNET_FILE);
  const results = parseResults(repository.text(resultsPath));
  const sonnet = fs.existsSync(sonnetPath) ? parseSonnetResults(repository.text(sonnetPath)) : null;
  if (!results || !sonnet) {
    const problem = results
      ? `${SONNET_FILE} missing or not parsed: check its pooled row, cost per passing run line, passing-test-run line and ${PASSIVE_HEADING} section`
      : `${RESULTS_FILE} could not be parsed: check header, pooled row, case rows, cost per passing run line and geometric mean row`;
    assertNoProblems(report, [problem], targets.length + 1, 'bench numbers', 'benchmark numbers match evals-cost/RESULTS.md');
    return;
  }
  const expected = { ...results, ...sonnet };
  const problems = targets.flatMap((file) => {
    const text = repository.text(repository.join(file));
    return prefixErrors(file, [...CHECKERS[file](text, expected), ...checkClaims(text, expected)]);
  });
  assertNoProblems(report, problems, targets.length + 1, 'bench numbers', `every benchmark figure in ${targets.length} files matches ${RESULTS_FILE}`);
}
