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
const HERO_CELL = /<td[^>]*><h3>([\s\S]*?)<\/td>/g;
const PER_PASSING_SAVING = /^(\d+% (?:cheaper|less))<\/h3>[\s\S]*?per passing run/;
const SENTENCE = /(?:[^.!?\n]|[.!?](?=\S))+/g;
const PROSE_SAVING = /\d+% (?:less|lower|cheaper|savings?)\b/g;
const PER_PASSING_RUN = /per[ -]passing[ -]run/i;
const RUNS_EACH = /(bossy \d+, Claude \d+ runs each|\d+ runs each)/g;
const HOOKS_ONLY = /hooks[ -]only|\bpassive\b/i;
const namesOpus = (text) => /\bOpus\b/.test(text);
const namesSonnet = (text) => /\bSonnet\b/.test(text);
const ARMS = [
  { key: 'opus', label: ['Opus 5.5 high', '/bossy:orchestrate'], source: RESULTS_FILE, isNamedIn: (text) => namesOpus(text) && !HOOKS_ONLY.test(text) },
  { key: 'opusPassive', label: ['Opus 5.5 high', 'hooks only'], source: RESULTS_FILE, isNamedIn: (text) => namesOpus(text) && HOOKS_ONLY.test(text) },
  { key: 'passive', label: ['Sonnet 5.5 medium', 'hooks only'], source: SONNET_FILE, isNamedIn: (text) => namesSonnet(text) && HOOKS_ONLY.test(text) },
  { key: 'sonnet', label: ['Sonnet 5.5 medium', '/bossy:orchestrate'], source: SONNET_FILE, isNamedIn: (text) => namesSonnet(text) && text.includes('orchestrate') && !HOOKS_ONLY.test(text) }
];
const SONNET_START = 'bossy started on Sonnet 5.5';
const BENCH_COLUMNS = ['Cost', 'Cost per passing run', 'Tokens', 'Runs passing every check'];
const DOLLAR_PER_RUN = /\$\d[\d.]*[^\n]{0,40}?(?:per run|Claude Code alone|bossy ·)|(?:per run|Claude Code alone|bossy ·)[^\n]{0,40}?\$\d[\d.]*/g;
const README_REQUIREMENT = 'Needs `git` and `node` 22+';
const MANIFESTS = [
  ['package.json', (manifest) => manifest.description],
  ['.claude-plugin/plugin.json', (manifest) => manifest.description],
  ['.claude-plugin/marketplace.json', (manifest) => manifest.plugins?.[0]?.description]
];

const armName = (arm) => arm.label.join(' + ');
const armsNamedIn = (text) => ARMS.filter((arm) => arm.isNamedIn(text));
const armOf = (text) => {
  const named = armsNamedIn(text);
  return named.length === 1 ? named[0] : undefined;
};
const namesBash = (text) => /\bbash on PATH/.test(text.replace(/<\/?code>|`/g, ''));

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

function sectionAt(text, start) {
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

function parseArm(text, arm) {
  const rows = parseTableRows(text.split('\n'));
  const pooled = rows.get('pooled');
  const perPassing = new RegExp(`^Cost per passing run: ${arm} (\\d+)% (less|more) than bare$`, 'm').exec(text);
  if (!pooled || pooled.length < 7 || !perPassing) return null;
  const comparisons = parseCaseRows(rows).map((cells) => comparePassRates(cells[5], cells[6]));
  const costCi = /\[[\d.]+,\s*([\d.]+)\]/.exec(rows.get('geometric mean')?.[1] ?? '');
  const values = {
    cost: parseSignedCost(pooled[4]),
    costPerPassing: (perPassing[2] === 'less' ? -1 : 1) * Number(perPassing[1]),
    tokens: parseSignedCost(pooled[1]),
    barePasses: pooled[5],
    bossyPasses: pooled[6],
    wins: comparisons.filter((sign) => sign > 0).length,
    losses: comparisons.filter((sign) => sign < 0).length
  };
  if (comparisons.includes(null) || Object.values(values).includes(null)) return null;
  return { ...values, costUpper: costCi ? Number(costCi[1]) : Infinity };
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
  const opus = parseArm(sectionAt(text, 0), 'bossy');
  const passiveStart = text.indexOf(PASSIVE_HEADING);
  const opusPassive = passiveStart < 0 ? null : parseArm(sectionAt(text, passiveStart), 'passive');
  if (!opus || !opusPassive) return null;
  const caseRows = parseCaseRows(rows);
  const values = {
    opus,
    opusPassive,
    bossyStartsOnSonnet: /\bbossy claude-sonnet/.test(/^Start:.*$/m.exec(text)?.[0] ?? ''),
    cases: Number(header[1]),
    cheaperTasks: caseRows.filter((cells) => parsePercent(cells[4], 'saved') > 0).length,
    fullPassTasks: caseRows.filter((cells) => isFullPass(cells[6])).length,
    noWorkerTasks: caseRows.filter((cells) => cells[7] === '0').length,
    bareRuns: Number(header[2] ?? header[3]),
    runsEach: header[2] ? `${header[2]} runs each` : `bossy ${header[4]}, Claude ${header[3]} runs each`,
    tokensMore: parsePercent(pooled[1], 'more'),
    seniorSaved: parsePercent(pooled[2], 'saved'),
    costSaved: parsePercent(pooled[4], 'saved'),
    costPerPassingLess: -opus.costPerPassing,
    barePasses: pooled[5],
    bossyPasses: pooled[6],
    barePassPct: parsePassPercent(pooled[5]),
    bossyPassPct: parsePassPercent(pooled[6]),
    smallRename: parsePercent(rows.get('small-rename')?.[4] ?? '', 'saved'),
    largeFind: parsePercent(rows.get('large-find-callers')?.[4] ?? '', 'saved'),
    largeRename: parsePercent(rows.get('large-rename-option')?.[4] ?? '', 'saved'),
    fixSort: parseSignedCost(rows.get('fix-sort-diagnosis')?.[4] ?? ''),
    fixPagination: parseSignedCost(rows.get('fix-pagination-bug')?.[4] ?? ''),
    largeFindSeniorCell: rows.get('large-find-callers')?.[2] ?? '',
    passWins: opus.wins,
    passLosses: opus.losses,
    costUpper: Number(costCi[2]),
    timeCrossesOne: Number(timeCi[1]) <= 1 && Number(timeCi[2]) >= 1
  };
  if (Object.values(values).some((entry) => entry === null)) return null;
  values.unknownBugCosts = [values.fixSort, values.fixPagination].sort((left, right) => left - right);
  return values;
}

function parseSonnetResults(text) {
  const passiveStart = text.indexOf(PASSIVE_HEADING);
  const sonnet = parseArm(sectionAt(text, 0), 'bossy');
  const passive = passiveStart < 0 ? null : parseArm(sectionAt(text, passiveStart), 'passive');
  const testRuns = /Of the (\d+) runs whose case checks for a passing test run after the edit \(\d+ cases\), bare Sonnet showed one in (\d+) and bossy in (\d+)\./.exec(text);
  if (!sonnet || !passive || !testRuns) return null;
  return {
    sonnet,
    passive,
    sonnetCostMore: sonnet.cost,
    sonnetTestRuns: Number(testRuns[1]),
    sonnetBareTestRuns: Number(testRuns[2]),
    sonnetBossyTestRuns: Number(testRuns[3]),
    passiveBarePasses: passive.barePasses,
    passivePasses: passive.bossyPasses
  };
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
  return { pattern: /Passive mode on bare Sonnet: (\d+ of \d+) runs passed every check against (\d+ of \d+)\b/g, expected: [expected.passivePasses, expected.passiveBarePasses], label: 'passive Sonnet' };
}

const markdownCells = (line) => (line.startsWith('|') ? line.split('|').slice(1, -1).map((cell) => cell.trim()) : []);
const isBenchHeader = (cells) => cells.slice(1).join('|') === BENCH_COLUMNS.join('|');

function markdownBenchRows(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => isBenchHeader(markdownCells(line)));
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start + 1 && !line.startsWith('|'));
  return lines.slice(start + 2, end < 0 ? undefined : end).map(markdownCells);
}

function htmlBenchRows(text) {
  const htmlCells = (row) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, '').trim());
  for (const table of text.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)) {
    const [header, ...rows] = [...table[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) => htmlCells(row[1]));
    if (header && isBenchHeader(header)) return rows;
  }
  return null;
}

function benchCells(arm) {
  return [describeCost(arm.cost), describeCost(arm.costPerPassing), describeCost(arm.tokens), `${arm.bossyPasses} vs ${arm.barePasses}`];
}

function checkBenchRows(rows, expected) {
  if (!rows) return [`missing benchmark table with columns ${BENCH_COLUMNS.join(' | ')}`];
  const errors = rows.length === ARMS.length ? [] : [`benchmark table has ${rows.length} rows instead of ${ARMS.length}, one each for ${ARMS.map(armName).join(', ')}`];
  for (const arm of ARMS) {
    const row = rows.find((cells) => armOf(cells[0]) === arm);
    if (!row) {
      errors.push(`benchmark table has no row for ${armName(arm)}`);
      continue;
    }
    benchCells(expected.arms[arm.key]).forEach((cell, index) => {
      if (row[index + 1] !== cell) errors.push(`benchmark row "${row[0]}" ${BENCH_COLUMNS[index]} says ${row[index + 1]} instead of ${cell}`);
    });
  }
  return errors;
}

function passEvidence({ wins, losses }) {
  const decisiveCases = wins + losses;
  const pValue = signTest(wins, losses);
  return { decisiveCases, pValue, isShown: decisiveCases >= MIN_DECISIVE_CASES && pValue < SIGN_TEST_LIMIT };
}

function checkArmCaveats(text, expected) {
  const lines = text.split('\n').filter((line) => !line.startsWith('|') && line.includes('differ on'));
  return ARMS.flatMap((arm) => {
    const { decisiveCases, pValue, isShown } = passEvidence(expected.arms[arm.key]);
    const want = `differ on ${decisiveCases} of ${expected.cases} tasks`;
    const line = lines.find((entry) => armOf(entry) === arm);
    if (!line) return [`missing caveat for ${armName(arm)}: say "${want}"`];
    const said = /differ on \d+ of \d+ tasks/.exec(line)?.[0];
    const errors = said === want ? [] : [`caveat for ${armName(arm)} says ${said ?? 'nothing'} instead of ${want.replace('differ on ', '')}`];
    if (!isShown && !(line.includes('too few to call a difference') && line.includes(`p = ${pValue}`))) {
      errors.push(`caveat for ${armName(arm)} must say "too few to call a difference" and "p = ${pValue}"`);
    }
    return errors;
  });
}

function armsInScope(text) {
  const named = armsNamedIn(text);
  if (named.length > 0 || !namesSonnet(text)) return named;
  return ARMS.filter((arm) => arm.source === SONNET_FILE);
}

function unshownPerPassingSavings(claim, scopes, expected) {
  const arms = scopes.map(armsInScope).find((named) => named.length > 0) ?? [ARMS[0]];
  return arms.flatMap((arm) => {
    const { costUpper } = expected.arms[arm.key];
    const { decisiveCases, pValue, isShown } = passEvidence(expected.arms[arm.key]);
    if (isShown || costUpper < 1) return [];
    return [`"${claim}" for ${armName(arm)} rests on a pass gap too small to show: pass counts differ on ${decisiveCases} of ${expected.cases} tasks (sign test p = ${pValue}) and the cost 95% interval upper end is ${costUpper}x, not below 1.0x`];
  });
}

function checkPerPassingHeroCells(text, expected) {
  return [...text.matchAll(HERO_CELL)].flatMap(([, cell]) => {
    const claim = PER_PASSING_SAVING.exec(cell)?.[1];
    if (!claim) return [];
    return unshownPerPassingSavings(`${claim} per passing run`, [cell], expected).map((error) => `hero cell ${error}; remove the claim from the hero`);
  });
}

const isListItem = (line) => /^\s*- /.test(line);

function blockScopes(lines, at) {
  const scopes = [lines[at]];
  let index = at - 1;
  if (isListItem(lines[at])) {
    while (index >= 0 && (isListItem(lines[index]) || lines[index].trim() === '')) index -= 1;
    if (index >= 0) scopes.push(lines[index]);
  } else {
    for (; index >= 0 && lines[index].trim() !== ''; index -= 1) scopes.push(lines[index]);
  }
  const heading = lines.slice(0, at).findLast((line) => line.startsWith('#'));
  return heading ? [...scopes, heading] : scopes;
}

function proseSavingClaims(sentence) {
  const run = PER_PASSING_RUN.exec(sentence);
  if (!run) return [];
  return [...sentence.matchAll(PROSE_SAVING)].map((saving) => {
    const start = Math.min(saving.index, run.index);
    const end = Math.max(saving.index + saving[0].length, run.index + run[0].length);
    return sentence.slice(start, end);
  });
}

const startsBlock = (line) => line.trim() === '' || /^\s*(?:[-*>#]|\d+\.)/.test(line);

function unwrappedLines(text) {
  return text.split('\n').reduce((lines, line) => {
    const previous = lines.at(-1);
    if (previous === undefined || startsBlock(line) || previous.trim() === '' || previous.startsWith('#')) return [...lines, line];
    return [...lines.slice(0, -1), `${previous} ${line.trim()}`];
  }, []);
}

function checkPerPassingProse(text, expected) {
  const lines = unwrappedLines(text);
  return lines.flatMap((line, at) => [...line.matchAll(SENTENCE)].flatMap(([sentence]) => proseSavingClaims(sentence)
    .flatMap((claim) => unshownPerPassingSavings(claim, [sentence, ...blockScopes(lines, at)], expected).map((error) => `${error}; remove the claim`))));
}

function checkZeroOpusTokens(text, expected) {
  return text.split('\n').filter((line) => /(?<![\d.])0 Opus tokens/.test(line)).map((line) => {
    if (!line.includes('large-find-callers')) return '"0 Opus tokens" without large-find-callers: keep it next to that case only';
    if (expected.largeFindSeniorCell !== '100% saved') return `"0 Opus tokens" next to large-find-callers, but ${RESULTS_FILE} says Senior tokens ${expected.largeFindSeniorCell}; remove it`;
    return null;
  }).filter(Boolean);
}

function checkSonnetStart(claim, expected) {
  if (!expected.bossyStartsOnSonnet || claim.includes(SONNET_START)) return [];
  return [`"${/\d+% cheaper/.exec(claim)[0]}" against Opus 5.5 high must say "${SONNET_START}": the ${RESULTS_FILE} header shows bossy started on Sonnet`];
}

function checkReadmeShape(text) {
  const errors = [...text.matchAll(DOLLAR_PER_RUN)].map((match) => `shows a dollar cost "${match[0]}"; give the % change from ${RESULTS_FILE} instead`);
  if (text.includes('Built for Opus users')) errors.push('says "Built for Opus users"; bossy is for every user, drop it');
  if (!text.includes(README_REQUIREMENT)) errors.push(`missing requirement line "${README_REQUIREMENT}"`);
  if (namesBash(text)) errors.push('names bash on PATH as a requirement; bossy runs no bash for users, drop it');
  return errors;
}

function checkReadme(text, expected) {
  const errors = checkMatches(text, [
    { pattern: /(\d+) (?:coding )?tasks\b/g, expected: [expected.cases], label: 'task count' },
    { pattern: RUNS_EACH, expected: [expected.runsEach], label: 'runs per task' },
    { pattern: /small rename itself, (\d+)% cheaper/g, expected: [expected.smallRename], label: 'demo alt small-rename saving' },
    { pattern: /<h3>(\d+)% cheaper<\/h3>than Claude Code/g, expected: [expected.costSaved], label: 'hero cost saved' },
    { pattern: /<h3>(\d+) of (\d+)<\/h3>tasks cheaper/g, expected: [expected.cheaperTasks, expected.cases], label: 'hero cheaper tasks' },
    { pattern: /(\d+)% fewer Opus tokens/g, expected: [expected.seniorSaved], label: 'Opus tokens saved' },
    { pattern: /Every check passed on (\d+) of (\d+) tasks/g, expected: [expected.fullPassTasks, expected.cases], label: 'tasks passing every check' },
    { pattern: /(\d+) of (\d+) tasks needed no worker/g, expected: [expected.noWorkerTasks, expected.cases], label: 'tasks without a worker' },
    { pattern: /passing test after its edit in (\d+) of (\d+) checked runs/g, expected: [expected.sonnetBareTestRuns, expected.sonnetTestRuns], label: 'bare Sonnet passing-test runs' },
    { pattern: /<h3>(\d+)% cheaper<\/h3>per passing run/g, expected: [expected.costPerPassingLess], label: 'hero cost per passing run' },
    { pattern: /<h3>Works with no setup<\/h3>[^\n]*?(\d+ of \d+) runs passing every check against (\d+ of \d+)/g, expected: [expected.passivePasses, expected.passiveBarePasses], label: 'hero no-setup passes' },
    { pattern: /large-find-callers: (\d+)% cheaper/g, expected: [expected.largeFind], label: 'large-find-callers saving' },
    { pattern: /bossy showed one in (\d+)\b/g, expected: [expected.sonnetBossyTestRuns], label: 'Sonnet passing-test runs' },
    { pattern: /bare Opus: (\d+) of (\d+) \(/g, expected: failedRuns(expected.barePasses), label: 'bare failed runs' },
    { pattern: /bossy: (\d+) of (\d+)\b/g, expected: failedRuns(expected.bossyPasses), label: 'bossy failed runs' },
    { pattern: /(\d+)% cheaper on a 12-file rename/g, expected: [expected.largeRename], label: 'large-rename-option saving' }
  ]);
  errors.push(
    ...checkUnknownBugPair(text, expected.unknownBugCosts),
    ...checkPerPassingHeroCells(text, expected),
    ...checkZeroOpusTokens(text, expected),
    ...checkBenchRows(markdownBenchRows(text), expected),
    ...checkArmCaveats(text, expected),
    ...checkReadmeShape(text),
    ...[...text.matchAll(/<h3>\d+% cheaper<\/h3>[^\n]*Opus 5\.5 high[^\n]*/g)].flatMap(([claim]) => checkSonnetStart(claim, expected))
  );
  if (expected.timeCrossesOne && /\btime (?:by \d+%|\d+% (?:saved|faster|less))\b/i.test(text)) {
    errors.push(`claims a time saving while ${RESULTS_FILE} time 95% CI crosses 1.0x; remove the time claim`);
  }
  return errors;
}

function lineAt(text, index) {
  const end = text.indexOf('\n', index);
  return text.slice(text.lastIndexOf('\n', index) + 1, end < 0 ? undefined : end);
}

function armsAt(text, index) {
  const line = lineAt(text, index);
  const named = armsNamedIn(line);
  return named.length === 0 || /every row/i.test(line) ? ARMS : named;
}

function checkClaims(text, expected) {
  const errors = [];
  for (const claim of text.matchAll(NO_DIFFERENCE_CLAIM)) {
    for (const arm of armsAt(text, claim.index)) {
      const { decisiveCases, pValue, isShown } = passEvidence(expected.arms[arm.key]);
      if (isShown) errors.push(`"${claim[0]}" contradicts ${arm.source}: ${decisiveCases} decisive cases, sign test p = ${pValue}`);
    }
  }
  for (const claim of SIDE_BY_SIDE_PASS_RATES.flatMap((pattern) => [...text.matchAll(pattern)])) {
    for (const arm of armsAt(text, claim.index)) {
      const { decisiveCases, pValue, isShown } = passEvidence(expected.arms[arm.key]);
      if (isShown) continue;
      const reason = decisiveCases < MIN_DECISIVE_CASES
        ? `${decisiveCases} decisive cases, at least ${MIN_DECISIVE_CASES} needed`
        : `sign test p = ${pValue}, below ${SIGN_TEST_LIMIT} needed`;
      errors.push(`pass-rate claim "${claim[0]}" not shown by ${arm.source}: ${reason}; give pass counts instead`);
    }
  }
  if (expected.costUpper >= 1 && COST_SAVING_CLAIM.test(text)) {
    errors.push(`claims a cost saving while ${RESULTS_FILE} cost 95% interval upper end is ${expected.costUpper}x, at least 1.0x; remove the cost claim`);
  }
  return errors;
}

function checkSiteHtml(text, expected) {
  const rows = htmlBenchRows(text);
  const newLayout = rows ? [...checkBenchRows(rows, expected), ...(namesBash(text) ? ['names bash on PATH as a requirement; bossy runs no bash for users, drop it'] : [])] : [];
  return [...newLayout, ...checkMatches(text, [
    { pattern: /(\d+)% cheaper than Claude Code alone on (\d+) eval cases/g, expected: [expected.costSaved, expected.cases], label: 'meta summary' },
    { pattern: /(\d+) coding tasks, (bossy \d+, Claude \d+ runs each|\d+ runs each): cost (\d+)% lower, runs passing every check (\d+ of \d+) against (\d+ of \d+)/g, expected: [expected.cases, expected.runsEach, expected.costSaved, expected.bossyPasses, expected.barePasses], label: 'chart alt' },
    { pattern: /small rename itself, (\d+)% cheaper/g, expected: [expected.smallRename], label: 'demo alt' }
  ])];
}

function checkSourcedPercents(text, expected) {
  const cheaper = new Set([expected.costSaved, expected.costPerPassingLess, expected.largeFind, expected.largeRename, expected.smallRename]);
  const lessPerPassing = new Set(Object.values(expected.arms).map((arm) => -arm.costPerPassing));
  return [
    ...[...text.matchAll(/(\d+)% cheaper/g)].filter((match) => !cheaper.has(Number(match[1]))),
    ...[...text.matchAll(/(\d+)% less per passing run/g)].filter((match) => !lessPerPassing.has(Number(match[1])))
  ].map((match) => `"${match[0]}" matches no figure in ${RESULTS_FILE} or ${SONNET_FILE}; take it from there`);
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
  errors.push(...checkUnknownBugPair(text, expected.unknownBugCosts), ...checkSourcedPercents(text, expected), ...checkPerPassingProse(text, expected));
  if (text.includes('hooks only') && namesBash(text)) errors.push('names bash on PATH as a requirement; bossy runs no bash for users, drop it');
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

function checkManifests(repository, expected) {
  const descriptions = MANIFESTS.filter(([file]) => fs.existsSync(repository.join(file)))
    .map(([file, pick]) => [file, String(pick(JSON.parse(repository.text(repository.join(file)))) ?? '')]);
  const errors = new Set(descriptions.map(([, description]) => description)).size > 1
    ? [`plugin descriptions differ across ${descriptions.map(([file]) => file).join(', ')}; make them identical`]
    : [];
  for (const [file, description] of descriptions) {
    for (const claim of description.matchAll(/(\d+)% cheaper/g)) {
      if (Number(claim[1]) !== expected.costSaved) errors.push(`${file}: description says ${claim[0]} instead of ${expected.costSaved}% (Opus pooled cost saved in ${RESULTS_FILE})`);
      if (!description.includes('Opus 5.5 high')) errors.push(`${file}: description claims ${claim[0]} without naming "Opus 5.5 high"`);
      else errors.push(...prefixErrors(file, checkSonnetStart(description, expected)));
    }
  }
  return errors;
}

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
      : `${RESULTS_FILE} could not be parsed: check header, pooled row, case rows, cost per passing run line, geometric mean row and ${PASSIVE_HEADING} section`;
    assertNoProblems(report, [problem], targets.length + 1, 'bench numbers', 'benchmark numbers match evals-cost/RESULTS.md');
    return;
  }
  const expected = { ...results, ...sonnet, arms: { opus: results.opus, opusPassive: results.opusPassive, passive: sonnet.passive, sonnet: sonnet.sonnet } };
  const problems = targets.flatMap((file) => {
    const text = repository.text(repository.join(file));
    return prefixErrors(file, [...CHECKERS[file](text, expected), ...checkClaims(text, expected)]);
  }).concat(checkManifests(repository, expected));
  assertNoProblems(report, problems, targets.length + 1, 'bench numbers', `every benchmark figure in ${targets.length} files matches ${RESULTS_FILE}`);
}
