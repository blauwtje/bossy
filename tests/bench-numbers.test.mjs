import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBenchNumbers } from '../scripts/checks/bench-numbers.mjs';
import { checkOutcome } from './check-outcome.mjs';

const BOSSY_RUN = '20261212T195534Z-claude-opus-5-5-skill';
const BARE_RUN = '20261210T225609Z-claude-opus-5-5-high';
const OLD_SECTION = `Start: claude-opus-5-5 high in both arms. 18 cases, 3 runs per arm

| Case | Cost |
| --- | --- |
| geometric mean | 0.59x [0.50, 0.70] n=18 |
`;
const STOPPED_SECTION = `## Same model: Opus 5.5 high

Stopped at the cost cap. The bossy run \`${BOSSY_RUN}\` ended after 53 of 54 runs.

| Case | Cost | Total tokens |
| --- | --- | --- |
| geometric mean | 1.23x [1.17, 1.28] n=18 | 1.27x [1.16, 1.37] n=18 |

Passes: bossy 53 of 53, bare 50 of 54.

The bare side is run \`${BARE_RUN}\`, regraded in \`evals-cost/data/${BARE_RUN}-regraded.json\`.
`;
const completeSection = (costCi) => `## Same model: Opus 5.5 high

The bossy run \`${BOSSY_RUN}\` against the bare run \`${BARE_RUN}\`.

| Case | Cost | Total tokens |
| --- | --- | --- |
| geometric mean | 0.80x ${costCi} n=18 | 1.10x [1.00, 1.20] n=18 |
`;
const README_REQUIREMENT = 'Claude Code only. Needs `git` and `node` 22+.';
const README = [
  '**bossy does nothing until `/bossy:bossy lite`, `/bossy:bossy full` or `/bossy:orchestrate`.**',
  README_REQUIREMENT,
  `Same model, Opus 5.5 high: the bossy run \`${BOSSY_RUN}\` stopped at its cost cap, so no saving is claimed. Bare side: \`${BARE_RUN}\`.`
].join('\n');
const MEASURED_CLAIM = 'On Opus 5.5 high bossy cost 1.23x as much as Claude Code alone (53 of 54 runs), and passed 53/53 against 50/54.';
const DESCRIPTION = 'Claude Code plugin that routes each task to the cheapest model above the judgment floor.';

function manifests(description) {
  return {
    'package.json': JSON.stringify({ name: 'bossy', description }),
    '.claude-plugin/plugin.json': JSON.stringify({ name: 'bossy', description }),
    '.claude-plugin/marketplace.json': JSON.stringify({ description: 'Plugins', plugins: [{ name: 'bossy', description }] })
  };
}

function makeFixture(overrides = {}) {
  return {
    'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}`,
    'README.md': README,
    'site/index.html': '<p>Claude Code only. Needs <code>git</code> and <code>node</code> 22 or newer.</p>',
    'site/llms.txt': 'Needs git and node 22 or newer.',
    'site/demo.svg': '<svg><tspan>done</tspan></svg>',
    ...manifests(DESCRIPTION),
    ...overrides
  };
}

test('passes when the same-model run stopped and no target claims a saving', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture());
  assert.equal(result.ok, true, result.detail);
});

const FAILS = {
  'a README saving while the run stopped': [{ 'README.md': `${README}\n<h3>41% cheaper</h3>than Claude Code alone` }, /README\.md:.*"41% cheaper".*run stopped/],
  'a README per-passing-run saving while the run stopped': [{ 'README.md': `${README}\n- 46% less per passing run` }, /README\.md:.*"46% less"/],
  'a site/llms.txt saving while the run stopped': [{ 'site/llms.txt': '- 41% cheaper.' }, /site\/llms\.txt:.*"41% cheaper"/],
  'a site/index.html saving while the run stopped': [{ 'site/index.html': '<p>cost 41% lower</p>' }, /site\/index\.html:.*"41% lower"/],
  'a site/demo.svg saving while the run stopped': [{ 'site/demo.svg': '<tspan>41% cheaper than Claude on this task</tspan>' }, /site\/demo\.svg:.*"41% cheaper"/],
  'a manifest saving while the run stopped': [manifests('bossy was 41% cheaper than Claude Code alone on Opus 5.5 high.'), /package\.json:.*"41% cheaper"/],
  'a "saves 30%" claim while the run stopped': [{ 'README.md': `${README}\nbossy saves 30% per run.` }, /README\.md:.*"saves 30%"/],
  'a "2x cheaper" claim while the run stopped': [{ 'README.md': `${README}\nbossy is 2x cheaper.` }, /README\.md:.*"2x cheaper"/],
  'a "half the cost" claim while the run stopped': [manifests('bossy runs at half the cost of Claude Code alone.'), /package\.json:.*"half the cost"/],
  'a "30 % cheaper" claim while the run stopped': [{ 'README.md': `${README}\nbossy is 30 % cheaper.` }, /README\.md:.*"30 % cheaper"/],
  'a "41% Cheaper" claim while the run stopped': [{ 'site/llms.txt': '- 41% Cheaper.' }, /site\/llms\.txt:.*"41% Cheaper"/],
  'a saving with markup between while the run stopped': [{ 'site/index.html': '<p><b>41%</b> cheaper</p>' }, /site\/index\.html:.*"41%<\/b> cheaper"/],
  'a "fewer" claim while the run stopped': [{ 'README.md': `${README}\n100% fewer Opus tokens.` }, /README\.md:.*"100% fewer"/],
  'an "off" claim while the run stopped': [{ 'README.md': `${README}\n41% off your bill.` }, /README\.md:.*"41% off"/],
  'a "reduction" claim while the run stopped': [{ 'README.md': `${README}\na 41% reduction in cost.` }, /README\.md:.*"41% reduction"/],
  'a "0.59x of" claim while the run stopped': [{ 'README.md': `${README}\nbossy costs 0.59x of Claude Code alone.` }, /README\.md:.*"0\.59x of"/],
  'a "cuts cost by 41%" claim while the run stopped': [{ 'README.md': `${README}\nbossy cuts cost by 41%.` }, /README\.md:.*"cuts cost by 41%"/],
  'a "2x faster" claim while the run stopped': [{ 'README.md': `${README}\nbossy is 2x faster.` }, /README\.md:.*"2x faster"/],
  'a README without the bare run ID': [{ 'README.md': README.replace(`\`${BARE_RUN}\``, 'the bare run') }, new RegExp(`README\\.md:.*names no run ${BARE_RUN}`)],
  'a README without the bossy run ID': [{ 'README.md': README.replace(`\`${BOSSY_RUN}\``, 'the bossy run') }, new RegExp(`README\\.md:.*names no run ${BOSSY_RUN}`)],
  'a README that does not say the run stopped': [{ 'README.md': README.replace('stopped at its cost cap', 'ran') }, /README\.md:.*does not say the same-model run stopped/],
  'RESULTS.md without the same-model section': [{ 'evals-cost/RESULTS.md': OLD_SECTION }, /no "## Same model: Opus 5\.5 high" section/],
  'a complete run whose cost interval reaches 1.0x': [{ 'evals-cost/RESULTS.md': completeSection('[0.70, 1.02]'), 'README.md': `${README.replace('stopped at its cost cap', 'ran')}\n- 20% cheaper.` }, /README\.md:.*"20% cheaper".*upper end is 1\.02x/],
  'a complete run with no geometric mean row': [{ 'evals-cost/RESULTS.md': `## Same model: Opus 5.5 high\n\n\`${BOSSY_RUN}\` \`${BARE_RUN}\`\n` }, /neither says the run stopped nor holds a geometric mean cost interval/],
  'README dollar cost per run': [{ 'README.md': `${README}\n<th width="50%">Claude Code alone · $0.18</th>` }, /README\.md:.*dollar cost "Claude Code alone · \$0\.18"/],
  'README dollar cost before "per run"': [{ 'README.md': `${README}\nbossy: $0.10 per run` }, /README\.md:.*dollar cost "\$0\.10 per run"/],
  'README "Built for Opus users"': [{ 'README.md': `**Built for Opus users.**\n${README}` }, /README\.md:.*"Built for Opus users"/],
  'README naming bash as a requirement': [{ 'README.md': README.replace(README_REQUIREMENT, 'Claude Code only. Needs `git`, `bash` on `PATH`, and `node` 22+.') }, /README\.md:.*missing requirement line "Needs `git` and `node` 22\+".*names bash on PATH/],
  'a wrong cost ratio': [{ 'README.md': `${README}\nbossy cost 1.30x as much as Claude Code alone.` }, /README\.md:.*"1\.30x".*1\.23x/],
  'a wrong "costs N% more"': [{ 'README.md': `${README}\nbossy costs 30% more.` }, /README\.md:.*"costs 30% more"/],
  'a "costs N% less" on the stopped run': [{ 'README.md': `${README}\nbossy costs 23% less.` }, /README\.md:.*"costs 23% less"/],
  'a wrong "% more expensive" in a manifest': [manifests('bossy is 10% more expensive.'), /package\.json:.*"10% more expensive"/],
  'a pass count not measured': [{ 'README.md': `${README}\nbossy passed 54/54.` }, /README\.md:.*"54\/54"/],
  'pass counts in swapped order': [{ 'README.md': `${README}\nbossy passed 50/54 against 53/53.` }, /README\.md:.*"50\/54 against 53\/53"/],
  'pass percentages not measured': [{ 'README.md': `${README}\npassed 100% vs 90%.` }, /README\.md:.*"100% vs 90%"/],
  'a ratio claim while the section holds no ratio': [{ 'evals-cost/RESULTS.md': STOPPED_SECTION.replace(/^\| geometric mean.*\n/m, ''), 'README.md': `${README}\nbossy cost 1.23x as much.` }, /README\.md:.*"1\.23x".*no geometric mean cost ratio/],
  'a pass claim while the section holds no pass counts': [{ 'evals-cost/RESULTS.md': STOPPED_SECTION.replace(/^Passes:.*\n/m, ''), 'README.md': `${README}\npassed 53/53.` }, /README\.md:.*"53\/53".*no pass counts/],
  'a pass rate not measured': [{ 'README.md': `${README}\nbossy has a 90% pass rate.` }, /README\.md:.*"90% pass/],
  'a passed percentage not measured': [{ 'README.md': `${README}\nbossy passed 90% of runs.` }, /README\.md:.*"passed 90%"/],
  'manifest descriptions that differ': [{ 'package.json': JSON.stringify({ name: 'bossy', description: 'Something else.' }) }, /plugin descriptions differ/]
};

for (const [label, [override, pattern]] of Object.entries(FAILS)) {
  test(`fails on ${label}`, () => {
    const result = checkOutcome(checkBenchNumbers, makeFixture(override));
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

test('passes the measured ratio and pass counts on the stopped run', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'README.md': `${README}\n${MEASURED_CLAIM}\nbossy costs 23% more.` }));
  assert.equal(result.ok, true, result.detail);
});

test('leaves a pass threshold that is no pass rate alone', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'evals-cost/README.md': 'MET when cost saved is at least 20%, no case passes in a smaller share of runs.' }));
  assert.equal(result.ok, true, result.detail);
});

test('allows a saving once a complete run\'s cost interval ends below 1.0x', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': completeSection('[0.70, 0.92]'),
    'README.md': `${README.replace('stopped at its cost cap', 'ran')}\n- 20% cheaper.`
  }));
  assert.equal(result.ok, true, result.detail);
});

const REAL_REPO_SECTION = `## Real repo: full-stack-fastapi-template @ cd83fc1

**NOT MET.** bossy costs 1.01x [0.92, 1.06] of bare over 3 tasks.

| Case | Arm | Passed | Cost |
| --- | --- | --- | --- |
| fastapi-item-title-limit | bare | 2 of 2 | $0.2708 |
| fastapi-item-title-limit | bossy | 2 of 2 | $0.2494 |
| fastapi-rename-user-lookup | bare | 1 of 2 | $0.1421 |
| fastapi-rename-user-lookup | bossy | 2 of 2 | $0.1509 |

- bossy / bare cost: 1.01x [0.92, 1.06] n=2.
`;
const realRepoFixture = (claim) => makeFixture({
  'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n${REAL_REPO_SECTION}`,
  'README.md': `${README}\n${MEASURED_CLAIM}\n${claim}`
});

test('passes real-repo figures that match their own RESULTS section', () => {
  const result = checkOutcome(checkBenchNumbers, realRepoFixture('On a real repo at `cd83fc1` bossy cost 1.01x as much, and passed 4/4 against 3/4.'));
  assert.equal(result.ok, true, result.detail);
});

const REAL_REPO_FAILS = {
  'a real-repo ratio that differs from its section': ['On a real repo at `cd83fc1` bossy cost 0.95x as much.', /README\.md:.*"0\.95x".*1\.01x/],
  'a real-repo pass count that differs from its section': ['On a real repo at `cd83fc1` bossy passed 4/4 against 4/4.', /README\.md:.*"4\/4 against 4\/4"/],
  'a real-repo saving while its interval reaches 1.0x': ['On a real repo at `cd83fc1` bossy is 5% cheaper.', /README\.md:.*"5% cheaper".*1\.06x/],
  'the same-model ratio on the real-repo line': ['On a real repo at `cd83fc1` bossy cost 1.23x as much.', /README\.md:.*"1\.23x".*1\.01x/]
};

for (const [label, [claim, pattern]] of Object.entries(REAL_REPO_FAILS)) {
  test(`fails on ${label}`, () => {
    const result = checkOutcome(checkBenchNumbers, realRepoFixture(claim));
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

const PINNED_LEAD_SECTION = `## Pinned lead @ a1b2c3d

| Case | Arm | Passed | Cost |
| --- | --- | --- | --- |
| fastapi-item-title-limit | bossy | 3 of 3 | $0.20 |
| fastapi-item-title-limit | opus-xhigh | 3 of 3 | $0.50 |
| fastapi-item-title-limit | opus-medium | 2 of 3 | $0.22 |
| fastapi-item-title-limit | sonnet-medium | 1 of 3 | $0.13 |
| fastapi-rename-user-lookup | bossy | 2 of 3 | $0.20 |
| fastapi-rename-user-lookup | opus-xhigh | 3 of 3 | $0.50 |
| fastapi-rename-user-lookup | opus-medium | 2 of 3 | $0.22 |
| fastapi-rename-user-lookup | sonnet-medium | 2 of 3 | $0.13 |

- bossy / opus-xhigh cost: 0.40x [0.35, 0.45] n=3
- bossy / opus-medium cost: 0.90x [0.80, 1.10] n=3
- bossy / sonnet-medium cost: 1.50x [1.30, 1.70] n=3

COMPLETE
`;
const pinnedLeadFixture = (claim, section = PINNED_LEAD_SECTION) => makeFixture({
  'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n${section}`,
  'README.md': `${README}\n${MEASURED_CLAIM}\n${claim}`
});

test('passes pinned-lead figures on lines that each name their baseline', () => {
  const result = checkOutcome(checkBenchNumbers, pinnedLeadFixture([
    '**0.40x the cost of Opus at xhigh**, passing 5/6 against 6/6; 60% less.',
    'Against Opus medium bossy cost 0.90x as much and passed 5/6 against 4/6.',
    'Against Sonnet medium bossy cost 1.50x as much, costs 50% more, and passed 5/6 against 3/6.'
  ].join('\n')));
  assert.equal(result.ok, true, result.detail);
});

test('passes pinned-lead figures on lines that name the versioned baselines', () => {
  const result = checkOutcome(checkBenchNumbers, pinnedLeadFixture([
    '**0.40x the cost of Opus 5.5 at xhigh, passing 5/6 against 6/6.**',
    '- vs Opus 5.5 medium: 0.90x.',
    '- vs Sonnet 5.5 medium: 1.50x, so bossy costs 50% more.'
  ].join('\n')));
  assert.equal(result.ok, true, result.detail);
});

const CHEAPER_SECTION = PINNED_LEAD_SECTION.replace('0.40x [0.35, 0.45]', '0.30x [0.22, 0.37]');

test('passes "N% cheaper" that equals one minus the measured ratio', () => {
  const result = checkOutcome(checkBenchNumbers, pinnedLeadFixture('**70% cheaper than Opus 5.5 xhigh**', CHEAPER_SECTION));
  assert.equal(result.ok, true, result.detail);
});

test('fails "N% cheaper" that differs from one minus the measured ratio', () => {
  const result = checkOutcome(checkBenchNumbers, pinnedLeadFixture('**60% cheaper than Opus 5.5 xhigh**', CHEAPER_SECTION));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*"60% cheaper".*0\.3x/);
});

const PINNED_LEAD_FAILS = {
  'a swapped ratio on a versioned baseline line': ['- vs Sonnet 5.5 medium: 0.90x.', /README\.md:.*"0\.90x".*1\.5x/],
  'a swapped pinned-lead ratio': ['bossy cost 1.50x as much as Opus at xhigh.', /README\.md:.*"1\.50x".*0\.4x/],
  'a pass count of another baseline': ['Against Opus medium bossy passed 5/6 against 3/6.', /README\.md:.*"5\/6 against 3\/6"/],
  'a pinned-lead saving while its interval reaches 1.0x': ['Against Opus medium bossy is 10% cheaper.', /README\.md:.*"10% cheaper".*1\.1x/],
  'a pinned-lead ratio on a line naming no baseline': ['bossy cost 0.40x as much.', /README\.md:.*"0\.40x".*1\.23x/],
  'two baselines on one line': ['Against Opus medium and Sonnet medium bossy was measured.', /README\.md:.*"Opus medium" and "Sonnet medium" on one line/],
  'a pinned-lead saving from an incomplete run': ['bossy is 60% cheaper than Opus at xhigh.', /README\.md:.*"60% cheaper".*run stopped/, PINNED_LEAD_SECTION.replace(/^COMPLETE$/m, 'INCOMPLETE')],
  'a pinned-lead saving with no measured interval': ['bossy is 60% cheaper than Opus at xhigh.', /README\.md:.*"60% cheaper"/, PINNED_LEAD_SECTION.replace(/^(- bossy \/ opus-xhigh cost:).*$/m, '$1 no data')]
};

for (const [label, [claim, pattern, section]] of Object.entries(PINNED_LEAD_FAILS)) {
  test(`fails on ${label}`, () => {
    const result = checkOutcome(checkBenchNumbers, pinnedLeadFixture(claim, section));
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

test('passes a README that cites no same-model run and names no run', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'README.md': README_REQUIREMENT }));
  assert.equal(result.ok, true, result.detail);
});

test('passes a pinned-lead table row that names Opus xhigh without "at"', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n${PINNED_LEAD_SECTION}`,
    'README.md': `${README}\n| Opus 5.5 xhigh | 0.40x | 5/6 vs 6/6 |`
  }));
  assert.equal(result.ok, true, result.detail);
});

test('fails when evals-cost/RESULTS.md is missing while target files exist', () => {
  const fixture = makeFixture();
  delete fixture['evals-cost/RESULTS.md'];
  const result = checkOutcome(checkBenchNumbers, fixture);
  assert.equal(result.ok, false);
  assert.match(result.detail, /RESULTS\.md not found/);
});

const TASK_SIZE_ROW = '| Small fix | 3/3 | 1/3 | 3/3 | 0.58x | 1.63x |';
const TASK_SIZE_LINE = 'bossy cost 0.58x of plan mode and passed 3/3.';
const taskSizeFixture = (claim) => makeFixture({
  'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n## Task sizes, 2026-12-16\n\n${TASK_SIZE_LINE}\n\n${TASK_SIZE_ROW}\n`,
  'README.md': `${README}\n${MEASURED_CLAIM}\n${claim}`
});

test('passes task size lines copied unchanged from the results', () => {
  const result = checkOutcome(checkBenchNumbers, taskSizeFixture(`${TASK_SIZE_LINE}\n${TASK_SIZE_ROW}`));
  assert.equal(result.ok, true, result.detail);
});

const TASK_SIZE_HEADER = '| Task | bossy passed | Plan mode passed | Sonnet 5.5 high passed | Cost vs plan mode | Cost vs Sonnet 5.5 high |\n| --- | --- | --- | --- | --- | --- |';
const taskSizeTableFixture = (header) => ({
  ...taskSizeFixture(`${header}\n${TASK_SIZE_ROW}`),
  'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n## Task sizes, 2026-12-16\n\n${TASK_SIZE_HEADER}\n${TASK_SIZE_ROW}\n`
});

test('passes a task size row under the measured table header', () => {
  const result = checkOutcome(checkBenchNumbers, taskSizeTableFixture(TASK_SIZE_HEADER));
  assert.equal(result.ok, true, result.detail);
});

test('fails a task size row under swapped column names', () => {
  const swapped = TASK_SIZE_HEADER.replace('bossy passed | Plan mode passed', 'Plan mode passed | bossy passed');
  const result = checkOutcome(checkBenchNumbers, taskSizeTableFixture(swapped));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*with its table header/);
});

const TASK_SIZE_FAILS = {
  'a task size row with another ratio': TASK_SIZE_ROW.replace('0.58x', '0.48x'),
  'a task size row with another pass count': TASK_SIZE_ROW.replace('1/3', '0/3'),
  'a plan mode claim the results do not hold': 'bossy cost 0.48x of plan mode.',
  'a Sonnet 5.5 high claim the results do not hold': 'bossy passed 3/3 against 2/3 for Sonnet 5.5 high.',
  'a plan mode saving in percent': 'bossy is 42% cheaper than plan mode.'
};

for (const [label, claim] of Object.entries(TASK_SIZE_FAILS)) {
  test(`fails on ${label} and says to copy the measured line`, () => {
    const result = checkOutcome(checkBenchNumbers, taskSizeFixture(claim));
    assert.equal(result.ok, false);
    assert.match(result.detail, /README\.md:.*copy the line unchanged from "## Task sizes, "/);
  });
}

const LEAD_MODELS_HEADER = '| Lead | Passed | Cost per passed run | bossy costs |\n| --- | --- | --- | --- |';
const LEAD_MODELS_ROW = '| Sonnet 5.5 medium alone | 16/18 | $0.14 [0.09, 0.23] | 1.71x [1.36, 2.19] |';
const leadModelsFixture = (claim) => makeFixture({
  'evals-cost/RESULTS.md': `${OLD_SECTION}\n${STOPPED_SECTION}\n${PINNED_LEAD_SECTION}\n## Lead models, 2026-12-17\n\n${LEAD_MODELS_HEADER}\n${LEAD_MODELS_ROW}\n`,
  'evals-cost/HONEST-NUMBERS.md': claim
});

test('passes lead model rows copied unchanged from the results with their table header', () => {
  const result = checkOutcome(checkBenchNumbers, leadModelsFixture(`${LEAD_MODELS_HEADER}\n${LEAD_MODELS_ROW}`));
  assert.equal(result.ok, true, result.detail);
});

test('fails a lead model row with another ratio than the results', () => {
  const result = checkOutcome(checkBenchNumbers, leadModelsFixture(`${LEAD_MODELS_HEADER}\n${LEAD_MODELS_ROW.replace('1.71x', '1.21x')}`));
  assert.equal(result.ok, false);
  assert.match(result.detail, /HONEST-NUMBERS\.md:.*1\.21x/);
});
