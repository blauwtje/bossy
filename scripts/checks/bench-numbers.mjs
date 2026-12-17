import fs from 'node:fs';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';

const RESULTS_FILE = 'evals-cost/RESULTS.md';
const SAME_MODEL_HEADING = '## Same model: Opus 5.5 high';
const REAL_REPO_HEADING = '## Real repo: ';
const REAL_REPO_COMMIT = /^## Real repo: .*@ ([0-9a-f]{7,40})\s*$/m;
const REAL_REPO_COST = /^- bossy \/ bare cost: ([\d.]+)x \[([\d.]+),\s*([\d.]+)\]/m;
const PINNED_LEAD_HEADING = '## Pinned lead @ ';
const PINNED_LEAD_BASELINES = {
  'Opus at xhigh': ['opus-xhigh', /\bOpus (?:5\.5 )?(?:at )?xhigh\b/],
  'Opus medium': ['opus-medium', /\bOpus (?:5\.5 )?medium\b/],
  'Sonnet medium': ['sonnet-medium', /\bSonnet (?:5\.5 )?medium\b/]
};
const TASK_SIZES_HEADING = '## Task sizes, ';
const LEAD_MODELS_HEADING = '## Lead models, ';
const TASK_SIZES_BASELINE = /\bplan mode\b|\bSonnet 5\.5 high\b/i;
const ARM_PASSES = /^\| [^|]+ \| ([a-z-]+) \| (\d+) of (\d+) \|/gm;
const TARGET_FILES = ['README.md', 'evals-cost/README.md', 'site/index.html', 'site/llms.txt', 'site/demo.svg', 'evals-cost/HONEST-NUMBERS.md'];
const SAVING_CLAIM = /\b(?:saves?|cuts? (?:the )?costs? by) \d[\d.]*\s*%|\d+\s*%(?:\s|<[^>]*>)*(?:cheaper|less|lower|saved|savings?|fewer|off|reduction|faster)\b|\b\d[\d.]*x (?:cheaper|faster)\b|\b0\.\d+x of\b|\bhalf the cost\b/gi;
const RUN_ID = /`(\d{8}T\d{6}Z-[a-z0-9-]+)`/g;
const COST_INTERVAL = /^\| geometric mean \| ([\d.]+)x \[([\d.]+),\s*([\d.]+)\]/m;
const PASS_COUNTS = /^Passes: bossy (\d+) of (\d+), bare (\d+) of (\d+)\./m;
const RATIO_CLAIM = /\b\d+\.\d+x\b/g;
const PERCENT_COST_CLAIM = /\bcosts? (\d+)\s*% (more|less)\b|\b(\d+)\s*% (more|less) expensive\b|\b(\d+)\s*%(?:\s|<[^>]*>)*(cheaper)\b/gi;
const PAIR = /\b(\d+)(?:\/| of )(\d+)\b/g;
const PASS_PERCENT = /\b(\d+)\s*%\s+(?:of (?:the )?(?:runs |tasks )?)?pass|\bpass(?:ed|es|ing)?(?: rate)?(?: of)?:?\s+(\d+)\s*%/gi;
const PASS_WORD = /\bpass(?:ed|es|ing)?\b/i;
const SIDE_BY_SIDE_PAIRS = /\b(\d+)(?:\/| of )(\d+)\s+(?:against|vs\.?|versus)\s+(\d+)(?:\/| of )(\d+)\b/gi;
const SIDE_BY_SIDE_PERCENTS = /\b(\d+)\s*%\s+(?:against|vs\.?|versus)\s+(\d+)\s*%/gi;
const DOLLAR_PER_RUN = /\$\d[\d.]*[^\n]{0,40}?(?:per run|Claude Code alone|bossy ·)|(?:per run|Claude Code alone|bossy ·)[^\n]{0,40}?\$\d[\d.]*/g;
const SAME_MODEL_CITATION = /\bsame.model\b|\bClaude Code alone\b/i;
const README_REQUIREMENT = 'Needs `git` and `node` 22+';
const MANIFESTS = [
  ['package.json', (manifest) => manifest.description],
  ['.claude-plugin/plugin.json', (manifest) => manifest.description],
  ['.claude-plugin/marketplace.json', (manifest) => manifest.plugins?.[0]?.description]
];
const CHECK_NAME = 'bench numbers';
const PASS_TEXT = `benchmark claims match the "${SAME_MODEL_HEADING}" section of ${RESULTS_FILE}`;

const namesBash = (text) => /\bbash on PATH/.test(text.replace(/<\/?code>|`/g, ''));

function sliceSection(resultsText, heading) {
  const results = `\n${resultsText}`;
  const start = results.lastIndexOf(`\n${heading}`);
  if (start < 0) return null;
  const end = results.indexOf('\n## ', start + 1);
  return results.slice(start, end < 0 ? undefined : end);
}

function armPassCounts(section, baseline = 'bare') {
  const totals = { bossy: [0, 0], [baseline]: [0, 0] };
  for (const [, arm, passed, total] of section.matchAll(ARM_PASSES)) {
    if (!Object.hasOwn(totals, arm)) continue;
    totals[arm][0] += Number(passed);
    totals[arm][1] += Number(total);
  }
  return totals.bossy[1] && totals[baseline][1] ? [...totals.bossy, ...totals[baseline]] : undefined;
}

function parsePinnedLead(resultsText) {
  const section = sliceSection(resultsText, PINNED_LEAD_HEADING);
  if (section === null) return [];
  const isStopped = !/^COMPLETE$/m.test(section);
  return Object.entries(PINNED_LEAD_BASELINES).map(([words, [arm, namePattern]]) => {
    const cost = new RegExp(`^- bossy / ${arm} cost: ([\\d.]+)x \\[([\\d.]+),\\s*([\\d.]+)\\]`, 'm');
    return { words, namePattern, ...parseMeasured(section, cost.exec(section), armPassCounts(section, arm)), isStopped, label: 'pinned-lead' };
  });
}

function parseRealRepo(resultsText) {
  const section = sliceSection(resultsText, REAL_REPO_HEADING);
  const commit = section && REAL_REPO_COMMIT.exec(section)?.[1];
  if (!commit) return null;
  return { commit, ...parseMeasured(section, REAL_REPO_COST.exec(section), armPassCounts(section)) };
}

function parseSameModel(resultsText) {
  const section = sliceSection(resultsText, SAME_MODEL_HEADING);
  if (section === null) return null;
  return parseMeasured(section, COST_INTERVAL.exec(section), PASS_COUNTS.exec(section)?.slice(1));
}

function parseMeasured(section, costMatch, passCounts) {
  const cost = costMatch?.slice(1).map(Number);
  const passes = passCounts?.map(Number);
  return {
    label: 'same-model',
    runIds: [...new Set([...section.matchAll(RUN_ID)].map((match) => match[1]))],
    isStopped: /^Stopped\b/m.test(section),
    costRatio: cost?.[0] ?? null,
    costLower: cost?.[1] ?? null,
    costUpper: cost?.[2] ?? null,
    passes: passes ? { bossy: passes[0], bossyTotal: passes[1], bare: passes[2], bareTotal: passes[3] } : null
  };
}

const passPercent = (passed, total) => Math.round((passed / total) * 100);

function costClaimErrors(text, sameModel) {
  const { costRatio, costLower, costUpper, isStopped, label } = sameModel;
  const noRatio = (claim) => `claims "${claim}" but the ${label} section holds no geometric mean cost ratio`;
  const ratioErrors = [...text.matchAll(RATIO_CLAIM)].flatMap(([claim]) => {
    if (costRatio === null) return [noRatio(claim)];
    return Number.parseFloat(claim) === costRatio ? [] : [`claims "${claim}" but the measured geometric mean cost ratio is ${costRatio}x`];
  });
  const percentErrors = [...text.matchAll(PERCENT_COST_CLAIM)].flatMap((match) => {
    if (costRatio === null) return [noRatio(match[0])];
    const percent = Number(match[1] ?? match[3] ?? match[5]);
    const isMore = (match[2] ?? match[4] ?? match[6]).toLowerCase() === 'more';
    const isSupported = isMore
      ? costLower > 1 && percent === Math.round((costRatio - 1) * 100)
      : costUpper < 1 && !isStopped && percent === Math.round((1 - costRatio) * 100);
    return isSupported ? [] : [`claims "${match[0]}" but the measured cost ratio is ${costRatio}x [${costLower}, ${costUpper}]${isStopped ? ' from a stopped run' : ''}`];
  });
  return [...ratioErrors, ...percentErrors];
}

function passClaimErrors(text, sameModel) {
  const { passes, label } = sameModel;
  const noPasses = (claim) => `claims "${claim}" but the ${label} section holds no pass counts`;
  const pairText = (a, b) => `${a}/${b}`;
  const allowedPairs = passes ? [pairText(passes.bossy, passes.bossyTotal), pairText(passes.bare, passes.bareTotal), pairText(passes.bossyTotal, passes.bareTotal)] : [];
  const allowedPercents = passes ? [passPercent(passes.bossy, passes.bossyTotal), passPercent(passes.bare, passes.bareTotal)] : [];
  const lineErrors = text.split('\n').filter((line) => PASS_WORD.test(line)).flatMap((line) => {
    const pairErrors = [...line.matchAll(PAIR)]
      .filter((match) => !allowedPairs.includes(pairText(match[1], match[2])))
      .map(([claim]) => passes ? `claims "${claim}" but measured passes are ${allowedPairs.join(', ')}` : noPasses(claim));
    return pairErrors;
  });
  const percentErrors = [...text.matchAll(PASS_PERCENT)]
    .filter((match) => !allowedPercents.includes(Number(match[1] ?? match[2])))
    .map(([claim]) => passes ? `claims "${claim}" but measured pass rates are ${allowedPercents.join('% and ')}%` : noPasses(claim));
  const sideBySideErrors = [...text.matchAll(SIDE_BY_SIDE_PAIRS)].flatMap((match) => {
    if (!passes) return [noPasses(match[0])];
    const expected = `${pairText(passes.bossy, passes.bossyTotal)} ${pairText(passes.bare, passes.bareTotal)}`;
    return `${pairText(match[1], match[2])} ${pairText(match[3], match[4])}` === expected ? [] : [`claims "${match[0]}" but bossy then bare passed ${expected.replace(' ', ' against ')}`];
  }).concat([...text.matchAll(SIDE_BY_SIDE_PERCENTS)].flatMap((match) => {
    if (!passes) return [noPasses(match[0])];
    return Number(match[1]) === allowedPercents[0] && Number(match[2]) === allowedPercents[1] ? [] : [`claims "${match[0]}" but bossy then bare passed ${allowedPercents[0]}% against ${allowedPercents[1]}%`];
  }));
  return [...lineErrors, ...percentErrors, ...sideBySideErrors];
}

const measuredClaimErrors = (text, measured) => [...unsupportedSavings(text, measured), ...costClaimErrors(text, measured), ...passClaimErrors(text, measured)];

function pinnedLeadLineErrors(line, baselines) {
  if (baselines.length === 1) return measuredClaimErrors(line, baselines[0]);
  return [`names ${baselines.map(({ words }) => `"${words}"`).join(' and ')} on one line; give each baseline its own line`];
}

const firstCell = (line) => /^\| ([^|]+) \|/.exec(line)?.[1];
const holdsClaim = (line) => [RATIO_CLAIM, PAIR, SAVING_CLAIM, PERCENT_COST_CLAIM].some((pattern) => line.match(pattern));

function withTableHeaders(lines) {
  let header = '';
  return lines.map((line) => {
    if (!line.startsWith('|')) header = '';
    else if (!header) header = line;
    return `${header}\n${line}`;
  });
}

function claimErrors(text, sameModel) {
  const { taskSizeLines, leadModelLines } = sameModel;
  const taskSizeLabels = new Set(taskSizeLines.filter(holdsClaim).map(firstCell).filter(Boolean));
  const isTaskSizeClaim = (line) => holdsClaim(line) && (TASK_SIZES_BASELINE.test(line) || taskSizeLabels.has(firstCell(line)));
  const baselinesOn = (line) => sameModel.pinnedLead.filter(({ namePattern }) => namePattern.test(line));
  const allLines = text.split('\n');
  const linesWithHeader = withTableHeaders(allLines);
  const measuredWithHeader = withTableHeaders(taskSizeLines);
  const leadModelsWithHeader = withTableHeaders(leadModelLines);
  const isLeadModelCopy = (index) => holdsClaim(allLines[index]) && leadModelsWithHeader.includes(linesWithHeader[index]);
  const lines = allLines.filter((line, index) => !isTaskSizeClaim(line) && !isLeadModelCopy(index));
  return [
    ...allLines.filter((line, index) => isTaskSizeClaim(line) && !measuredWithHeader.includes(linesWithHeader[index]))
      .map((line) => `claims "${line}"; copy the line unchanged from "${TASK_SIZES_HEADING}" in ${RESULTS_FILE}, with its table header`),
    ...lines.filter((line) => baselinesOn(line).length > 0).flatMap((line) => pinnedLeadLineErrors(line, baselinesOn(line))),
    ...otherClaimErrors(lines.filter((line) => baselinesOn(line).length === 0).join('\n'), sameModel)
  ];
}

function otherClaimErrors(text, sameModel) {
  const { realRepo } = sameModel;
  if (!realRepo) return measuredClaimErrors(text, sameModel);
  const lines = text.split('\n');
  const namesCommit = (line) => line.includes(realRepo.commit);
  return [
    ...measuredClaimErrors(lines.filter((line) => !namesCommit(line)).join('\n'), sameModel),
    ...measuredClaimErrors(lines.filter(namesCommit).join('\n'), realRepo)
  ];
}

function unsupportedSavings(text, sameModel) {
  const { isStopped, costUpper, label } = sameModel;
  if (!isStopped && costUpper !== null && costUpper < 1) return [];
  const reason = isStopped
    ? `while the ${label} run stopped; claim no saving`
    : `while the ${label} cost 95% interval upper end is ${costUpper}x, not below 1.0x; claim no saving`;
  return [...text.matchAll(SAVING_CLAIM)].map(([claim]) => `claims "${claim}" ${reason}`);
}

function checkReadme(text, sameModel) {
  const errors = [...text.matchAll(DOLLAR_PER_RUN)].map((match) => `shows a dollar cost "${match[0]}"; give no cost figure`);
  if (text.includes('Built for Opus users')) errors.push('says "Built for Opus users"; bossy is for every user, drop it');
  if (!text.includes(README_REQUIREMENT)) errors.push(`missing requirement line "${README_REQUIREMENT}"`);
  if (namesBash(text)) errors.push('names bash on PATH as a requirement; bossy runs no bash for users, drop it');
  return errors.concat(citationErrors(text, sameModel));
}

function citationErrors(text, { runIds, isStopped }) {
  if (!SAME_MODEL_CITATION.test(text) && !runIds.some((runId) => text.includes(runId))) return [];
  const errors = runIds.filter((runId) => !text.includes(runId)).map((runId) => `names no run ${runId} from ${RESULTS_FILE}`);
  if (isStopped && !/\bstopped\b/i.test(text)) errors.push('does not say the same-model run stopped');
  return errors;
}

function checkManifests(repository, sameModel) {
  const descriptions = MANIFESTS.filter(([file]) => fs.existsSync(repository.join(file)))
    .map(([file, pick]) => [file, String(pick(JSON.parse(repository.text(repository.join(file)))) ?? '')]);
  const errors = new Set(descriptions.map(([, description]) => description)).size > 1
    ? [`plugin descriptions differ across ${descriptions.map(([file]) => file).join(', ')}; make them identical`]
    : [];
  return errors.concat(descriptions.flatMap(([file, description]) => prefixErrors(file, claimErrors(description, sameModel))));
}

export function checkBenchNumbers(report, repository) {
  const targets = TARGET_FILES.filter((file) => fs.existsSync(repository.join(file)));
  const resultsPath = repository.join(RESULTS_FILE);
  if (!fs.existsSync(resultsPath)) {
    const problems = targets.length === 0 ? [] : [`${RESULTS_FILE} not found: add benchmark results before verifying claims`];
    assertNoProblems(report, problems, targets.length, CHECK_NAME, PASS_TEXT);
    return;
  }
  const resultsText = repository.text(resultsPath);
  const sameModel = parseSameModel(resultsText);
  if (sameModel) Object.assign(sameModel, { realRepo: parseRealRepo(resultsText), pinnedLead: parsePinnedLead(resultsText), taskSizeLines: sliceSection(resultsText, TASK_SIZES_HEADING)?.split('\n') ?? [], leadModelLines: sliceSection(resultsText, LEAD_MODELS_HEADING)?.split('\n') ?? [] });
  if (!sameModel || (!sameModel.isStopped && sameModel.costUpper === null)) {
    const problem = sameModel
      ? `${RESULTS_FILE} "${SAME_MODEL_HEADING}" section neither says the run stopped nor holds a geometric mean cost interval`
      : `${RESULTS_FILE} has no "${SAME_MODEL_HEADING}" section`;
    assertNoProblems(report, [problem], targets.length + 1, CHECK_NAME, PASS_TEXT);
    return;
  }
  const problems = targets.flatMap((file) => {
    const text = repository.text(repository.join(file));
    const errors = claimErrors(text, sameModel);
    return prefixErrors(file, file === 'README.md' ? [...checkReadme(text, sameModel), ...errors] : errors);
  }).concat(checkManifests(repository, sameModel));
  assertNoProblems(report, problems, targets.length + 1, CHECK_NAME, PASS_TEXT);
}
