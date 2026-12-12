import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBenchNumbers } from '../scripts/checks/bench-numbers.mjs';
import { checkOutcome } from './check-outcome.mjs';

const OPUS_PASSIVE_SECTION = `## Passive arm on Opus 5.5 high, 2026-12-10

Start: claude-opus-5-5 high in both arms. 18 cases, 3 runs per arm, 2026-12-10, claude 2.1.341

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes passive | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| small-quote-style | 111% more | 111% more | 100% more | 36% more | 0 of 3 | 3 of 3 | 0 |
| small-rename | 10% more | 10% more | 15% more | 8% more | 3 of 3 | 3 of 3 | 0 |
| pooled | 17% more | 14% more | 25% more | 13% more | 48 of 54 | 51 of 54 | 348 |

Cost per passing run: passive 6% more than bare
`;

function makeResults(timeCi = '[0.78, 1.15]') {
  return `Start: claude-opus-5-5 high in both arms. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-06, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fix-pagination-bug | 115% more | 11% saved | 214% more | 45% more | 3 of 3 | 3 of 3 | 708 |
| fix-sort-diagnosis | 34% more | 35% saved | 16% more | 9% more | 2 of 3 | 3 of 3 | 630 |
| large-find-callers | 31% saved | 100% saved | 36% saved | 58% saved | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 14% saved | 100% saved | 44% saved | 49% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 53% more | 100% saved | 16% more | 31% saved | 0 of 3 | 2 of 3 | 0 |
| small-rename | 42% more | 100% saved | 26% more | 27% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 28% more | 92% saved | 5% saved | 32% saved | 48 of 54 | 54 of 54 | 708 |

Cost per passing run: bossy 38% less than bare

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| large-find-callers | 0.176 / 0.0754 = 0.43x | 112000 / 87200 = 0.78x | 1280 / 1050 = 0.83x | 6 / 4 = 0.67x | 17 / 10.5 = 0.62x |
| small-rename | 0.118 / 0.0872 = 0.74x | 93200 / 132000 = 1.42x | 656 / 1530 = 2.33x | 5 / 12 = 2.40x | 10 / 13 = 1.30x |
| geometric mean | 0.67x [0.60, 0.76] n=18 | 1.30x [1.15, 1.48] n=18 | 1.33x [1.09, 1.64] n=18 | 1.37x [1.08, 1.75] n=18 | 0.94x ${timeCi} n=18 |

${OPUS_PASSIVE_SECTION}`;
}

const SONNET_RESULTS = `Start: bare claude-sonnet-5-5 medium, bossy claude-opus-5-5 skill. 18 cases, 3 runs per arm

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| small-rename | 85% more | n/a | 58% more | 54% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 68% more | n/a | 53% more | 64% more | 32 of 54 | 54 of 54 | 624 |

Cost per passing run: bossy 13% less than bare

Failed runs: Of the 42 runs whose case checks for a passing test run after the edit (14 cases), bare Sonnet showed one in 23 and bossy in 42.

## Passive arm

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes passive | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| small-rename | 87% more | n/a | 85% more | 24% more | 0 of 3 | 3 of 3 | 0 |
| pooled | 24% more | n/a | 19% more | 11% more | 36 of 54 | 51 of 54 | 0 |

Cost per passing run: passive 22% less than bare
`;

const BENCH_HEADER = '| Setup | Cost | Cost per passing run | Tokens | Runs passing every check |';
const OPUS_ROW = '| Opus 5.5 high, `/bossy:orchestrate` | 32% less | 38% less | 28% more | 54 of 54 vs 48 of 54 |';
const OPUS_PASSIVE_ROW = '| Opus 5.5 high, hooks only | 13% more | 6% more | 17% more | 51 of 54 vs 48 of 54 |';
const PASSIVE_ROW = '| Sonnet 5.5 medium, hooks only | 11% more | 22% less | 24% more | 51 of 54 vs 36 of 54 |';
const SONNET_ROW = '| Sonnet 5.5 medium, `/bossy:orchestrate` | 64% more | 13% less | 68% more | 54 of 54 vs 32 of 54 |';
const OPUS_CAVEAT = '- Opus 5.5 high, `/bossy:orchestrate`: pass counts differ on 2 of 18 tasks, too few to call a difference (sign test p = 0.5).';
const OPUS_PASSIVE_CAVEAT = '- Opus 5.5 high, hooks only: pass counts differ on 1 of 18 tasks, too few to call a difference (sign test p = 1).';
const PASSIVE_CAVEAT = '- Sonnet 5.5 medium, hooks only: pass counts differ on 1 of 18 tasks, too few to call a difference (sign test p = 1).';
const SONNET_CAVEAT = '- Sonnet 5.5 medium, `/bossy:orchestrate`: pass counts differ on 1 of 18 tasks, too few to call a difference (sign test p = 1).';
const PASSIVE_HERO = '<td align="center" width="25%"><h3>22% less</h3>per passing run on Sonnet 5.5 medium, hooks only<br><sub>11% more per run; too few to call a difference</sub></td>';
const NO_SETUP_HERO = '<td align="center" width="25%"><h3>Works with no setup</h3>no command needed<br><sub>Sonnet 5.5 medium, hooks only: 51 of 54 runs passing every check against 36 of 54; too few tasks differ to call a difference</sub></td>';
const README_REQUIREMENT = 'Claude Code only. Needs `git` and `node` 22+.';
const SITE_TABLE = [
  '<table>',
  '<tr><th>Setup</th><th>Cost</th><th>Cost per passing run</th><th>Tokens</th><th>Runs passing every check</th></tr>',
  '<tr><td>Opus 5.5 high, <code>/bossy:orchestrate</code></td><td>32% less</td><td>38% less</td><td>28% more</td><td>54 of 54 vs 48 of 54</td></tr>',
  '<tr><td>Opus 5.5 high, hooks only</td><td>13% more</td><td>6% more</td><td>17% more</td><td>51 of 54 vs 48 of 54</td></tr>',
  '<tr><td>Sonnet 5.5 medium, hooks only</td><td>11% more</td><td>22% less</td><td>24% more</td><td>51 of 54 vs 36 of 54</td></tr>',
  '<tr><td>Sonnet 5.5 medium, <code>/bossy:orchestrate</code></td><td>64% more</td><td>13% less</td><td>68% more</td><td>54 of 54 vs 32 of 54</td></tr>',
  '</table>'
].join('\n');
const OLD_SITE_REQUIREMENT = '<p>Claude Code only. Needs git, <code>bash</code> on <code>PATH</code> and <code>node</code> 22 or newer.</p>';
const NEW_SITE_REQUIREMENT = '<p>Claude Code only. Needs <code>git</code> and <code>node</code> 22 or newer.</p>';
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
    'evals-cost/RESULTS.md': makeResults(),
    'evals-cost/RESULTS-sonnet.md': SONNET_RESULTS,
    'README.md': [
      '<td align="center" width="25%"><h3>32% cheaper</h3>than Claude Code alone on Opus 5.5 high<br><sub>18 tasks, 3 runs each</sub></td>',
      '<td align="center" width="25%"><h3>38% cheaper</h3>per passing run</td>',
      '<td align="center" width="25%"><h3>4 of 18</h3>tasks cheaper</td>',
      NO_SETUP_HERO,
      '**large-find-callers: 58% cheaper, 0 Opus tokens**',
      '<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 27% cheaper than Claude on this task, then hands it off" width="640">',
      README_REQUIREMENT,
      'Most jobs stay with the boss: 4 of 18 tasks needed no worker.',
      BENCH_HEADER,
      '| --- | --- | --- | --- | --- |',
      OPUS_ROW,
      OPUS_PASSIVE_ROW,
      PASSIVE_ROW,
      SONNET_ROW,
      '',
      OPUS_CAVEAT,
      OPUS_PASSIVE_CAVEAT,
      PASSIVE_CAVEAT,
      SONNET_CAVEAT,
      '- Time: within noise.',
      '- **92% fewer Opus tokens** over all 18 tasks.',
      '- bare Opus: 6 of 54 (5 no passing test run, 1 wrong code)',
      '- bossy: 0 of 54',
      '- Every check passed on 5 of 18 tasks.',
      '- 49% cheaper on a 12-file rename.',
      '- The two unknown-cause bugs cost 9% and 45% more.',
      '- Bare Sonnet showed a passing test after its edit in 23 of 42 checked runs; bossy showed one in 42.'
    ].join('\n'),
    'site/index.html': [
      '<meta name="description" content="It was 32% cheaper than Claude Code alone on 18 eval cases.">',
      '<meta property="og:description" content="32% cheaper than Claude Code alone on 18 eval cases.">',
      '<img class="chart" src="bench-savings.svg" alt="bossy against Claude on Opus 5.5 high, 18 coding tasks, 3 runs each: cost 32% lower, runs passing every check 54 of 54 against 48 of 54, too few tasks differ to call a difference">',
      '<img class="demo" src="demo.svg" alt="small rename itself, 27% cheaper than Claude on this task">',
      OLD_SITE_REQUIREMENT
    ].join('\n'),
    'site/llms.txt': [
      'Needs git, bash on PATH and node 22 or newer.',
      'vs Claude Code alone, Opus 5.5 high, 18 cases, 3 runs each, list prices:',
      '- 32% cheaper.',
      '- 92% fewer tokens handled by Opus 5.5 high; all tokens 28% more; time level within noise.',
      '- Runs where every check passed on Opus 5.5 high: bossy 54 of 54, Claude Code alone 48 of 54. Only 2 of 18 tasks differ, too few to call a difference.',
      '- 58% cheaper on a question over about 120 modules, 49% cheaper on a rename across 12 files; two small unknown-cause bug fixes cost 9% and 45% more.',
      '- On Sonnet: bossy cost 64% more than bare Sonnet 5.5 medium.',
      '- Passive mode on bare Sonnet: 51 of 54 runs passed every check against 36 of 54; it costs 11% more per run.'
    ].join('\n'),
    'site/bench-savings.svg': [
      '<svg aria-label="18 coding tasks, 3 runs each: cost 32% lower, runs passing every check 54 of 54 against 48 of 54">',
      '<text>Opus 5.5 high · 18 tasks · 3 runs each</text><text x="488" y="300">2 of 18 tasks differ: too few to call a difference</text>',
      '<rect x="104" y="236" width="142.8" height="34" rx="17"/><text>−32%</text>',
      '<rect x="536" y="184" width="186.9" height="34" rx="17"/><text>48 of 54</text>',
      '<rect x="536" y="236" width="210.0" height="34" rx="17"/><text>54 of 54</text></svg>'
    ].join('\n'),
    'site/demo.svg': '<svg><tspan>27% cheaper than Claude on this task</tspan></svg>',
    'evals-cost/README.md': [
      'With the defaults, 36 case folders x 2 arms x 3 runs = 216 agent runs.',
      '- 18 cases, 3 runs per arm by default.',
      'On all 18 cases bossy cost 64% more than bare Sonnet 5.5 medium.'
    ].join('\n'),
    ...manifests(DESCRIPTION),
    ...overrides
  };
}

const readme = () => makeFixture()['README.md'];

test('passes when all targets match evals-cost/RESULTS.md', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture());
  assert.equal(result.ok, true, result.detail);
});

const DRIFT = {
  'drifted README hero cost tile': [{ 'README.md': readme().replace('<h3>32% cheaper</h3>', '<h3>35% cheaper</h3>') }, /README\.md:.*hero cost saved says 35 instead of 32/],
  'drifted README large-task line': [{ 'README.md': readme().replace('large-find-callers: 58% cheaper', 'large-find-callers: 60% cheaper') }, /README\.md:.*large-find-callers saving says 60 instead of 58/],
  'drifted README hero cheaper tasks': [{ 'README.md': readme().replace('<h3>4 of 18</h3>', '<h3>5 of 18</h3>') }, /README\.md:.*hero cheaper tasks says 5, 18 instead of 4, 18/],
  'README hero cheaper tasks counting a 0% saved case': [{ 'evals-cost/RESULTS.md': makeResults().replace('| 27% saved | 3 of 3 | 3 of 3 | 0 |', '| 0% saved | 3 of 3 | 3 of 3 | 0 |') }, /README\.md:.*hero cheaper tasks says 4, 18 instead of 3, 18/],
  'drifted README tasks passing every check': [{ 'README.md': readme().replace('Every check passed on 5 of 18', 'Every check passed on 6 of 18') }, /README\.md:.*tasks passing every check says 6, 18 instead of 5, 18/],
  'drifted README tasks without a worker': [{ 'README.md': readme().replace('4 of 18 tasks needed no worker', '9 of 18 tasks needed no worker') }, /README\.md:.*tasks without a worker says 9, 18 instead of 4, 18/],
  'drifted README bare Sonnet passing-test runs': [{ 'README.md': readme().replace('edit in 23 of 42', 'edit in 30 of 42') }, /README\.md:.*bare Sonnet passing-test runs says 30, 42 instead of 23, 42/],
  'drifted README Opus tokens saved': [{ 'README.md': readme().replace('**92% fewer Opus tokens**', '**90% fewer Opus tokens**') }, /README\.md:.*Opus tokens saved says 90 instead of 92/],
  'drifted README hero per-passing-run tile': [{ 'README.md': readme().replace('<h3>38% cheaper</h3>per passing run', '<h3>40% cheaper</h3>per passing run') }, /README\.md:.*hero cost per passing run says 40 instead of 38/],
  'drifted README task count': [{ 'README.md': readme().replace('<sub>18 tasks, 3 runs each', '<sub>16 tasks, 3 runs each') }, /README\.md:.*task count says 16 instead of 18/],
  'drifted README bare failed runs': [{ 'README.md': readme().replace('bare Opus: 6 of 54', 'bare Opus: 5 of 54') }, /README\.md:.*bare failed runs says 5, 54 instead of 6, 54/],
  'drifted README bossy failed runs': [{ 'README.md': readme().replace('bossy: 0 of 54', 'bossy: 1 of 54') }, /README\.md:.*bossy failed runs says 1, 54 instead of 0, 54/],
  'drifted README Sonnet passing runs': [{ 'README.md': readme().replace('bossy showed one in 42', 'bossy showed one in 40') }, /README\.md:.*Sonnet passing-test runs says 40 instead of 42/],
  'README unknown-bug costs in the wrong direction': [{ 'README.md': readme().replace('9% and 45% more', '9% and 45% less') }, /README\.md:.*unknown-bug costs say 9% less, 45% less instead of 9% more, 45% more/],
  'README dollar cost per run': [{ 'README.md': `${readme()}\n<th width="50%">Claude Code alone · $0.18</th>` }, /README\.md:.*dollar cost "Claude Code alone · \$0\.18"/],
  'README dollar cost before "per run"': [{ 'README.md': `${readme()}\nbossy: $0.10 per run` }, /README\.md:.*dollar cost "\$0\.10 per run"/],
  'README "Built for Opus users"': [{ 'README.md': `**bossy runs the job on cheaper models. Built for Opus users.**\n${readme()}` }, /README\.md:.*"Built for Opus users"/],
  'drifted README hero no-setup passes': [{ 'README.md': readme().replace('51 of 54 runs passing every check against 36 of 54', '51 of 54 runs passing every check against 32 of 54') }, /README\.md:.*hero no-setup passes says 51 of 54, 32 of 54 instead of 51 of 54, 36 of 54/],
  'README without the hero no-setup cell': [{ 'README.md': readme().replace(NO_SETUP_HERO, '') }, /README\.md:.*missing hero no-setup passes \(expected 51 of 54, 36 of 54\)/],
  'README "0 Opus tokens" on another case': [{ 'README.md': `${readme()}\nsmall-rename: 27% cheaper, 0 Opus tokens` }, /README\.md:.*"0 Opus tokens" without large-find-callers/],
  'README "0 Opus tokens" while large-find-callers used Opus': [{ 'evals-cost/RESULTS.md': makeResults().replace('| large-find-callers | 31% saved | 100% saved |', '| large-find-callers | 31% saved | 99% saved |') }, /README\.md:.*"0 Opus tokens".*Senior tokens 99% saved/],
  'drifted README benchmark Opus cost': [{ 'README.md': readme().replace('| 32% less | 38% less |', '| 30% less | 38% less |') }, /README\.md:.*benchmark row "Opus 5\.5 high, `\/bossy:orchestrate`" Cost says 30% less instead of 32% less/],
  'drifted README benchmark passive tokens': [{ 'README.md': readme().replace(PASSIVE_ROW, PASSIVE_ROW.replace('24% more', '25% more')) }, /README\.md:.*benchmark row "Sonnet 5\.5 medium, hooks only" Tokens says 25% more instead of 24% more/],
  'drifted README benchmark Sonnet cost per passing run': [{ 'README.md': readme().replace(SONNET_ROW, SONNET_ROW.replace('13% less', '13% more')) }, /README\.md:.*Cost per passing run says 13% more instead of 13% less/],
  'drifted README benchmark Sonnet passes': [{ 'README.md': readme().replace('54 of 54 vs 32 of 54', '54 of 54 vs 31 of 54') }, /README\.md:.*Runs passing every check says 54 of 54 vs 31 of 54 instead of 54 of 54 vs 32 of 54/],
  'README benchmark table without the passive row': [{ 'README.md': readme().replace(`${PASSIVE_ROW}\n`, '') }, /README\.md:.*benchmark table has 3 rows instead of 4.*no row for Sonnet 5\.5 medium \+ hooks only/],
  'README benchmark table with an extra row': [{ 'README.md': readme().replace(SONNET_ROW, `${SONNET_ROW}\n| Haiku | 1% less | 1% less | 1% less | 1 of 1 vs 1 of 1 |`) }, /README\.md:.*benchmark table has 5 rows instead of 4/],
  'README without the benchmark table': [{ 'README.md': readme().replace(BENCH_HEADER, '| Setup | Cost | Total tokens |') }, /README\.md:.*missing benchmark table with columns Cost \| Cost per passing run \| Tokens \| Runs passing every check/],
  'drifted README caveat decisive count': [{ 'README.md': readme().replace('Sonnet 5.5 medium, hooks only: pass counts differ on 1 of 18', 'Sonnet 5.5 medium, hooks only: pass counts differ on 3 of 18') }, /README\.md:.*caveat for Sonnet 5\.5 medium \+ hooks only says differ on 3 of 18 tasks instead of 1 of 18/],
  'README caveat without the p-value': [{ 'README.md': readme().replace(' (sign test p = 0.5)', '') }, /README\.md:.*caveat for Opus 5\.5 high \+ \/bossy:orchestrate must say "too few to call a difference" and "p = 0\.5"/],
  'README without a caveat for one arm': [{ 'README.md': readme().replace(SONNET_CAVEAT, '') }, /README\.md:.*missing caveat for Sonnet 5\.5 medium \+ \/bossy:orchestrate: say "differ on 1 of 18 tasks"/],
  'README naming bash as a requirement': [{ 'README.md': readme().replace(README_REQUIREMENT, 'Claude Code only. Needs `git`, `bash` on `PATH`, and `node` 22+.') }, /README\.md:.*missing requirement line "Needs `git` and `node` 22\+".*names bash on PATH/],
  'drifted site/index.html meta': [{ 'site/index.html': makeFixture()['site/index.html'].replace('32% cheaper than Claude Code alone on 18 eval cases', '37% cheaper than Claude Code alone on 18 eval cases') }, /site\/index\.html:.*37, 18 instead of 32, 18/],
  'drifted site/index.html benchmark row': [{ 'site/index.html': `${makeFixture()['site/index.html'].replace(OLD_SITE_REQUIREMENT, NEW_SITE_REQUIREMENT)}\n${SITE_TABLE.replace('<td>24% more</td>', '<td>20% more</td>')}` }, /site\/index\.html:.*benchmark row "Sonnet 5\.5 medium, hooks only" Tokens says 20% more instead of 24% more/],
  'site/index.html with the new table still naming bash': [{ 'site/index.html': `${makeFixture()['site/index.html']}\n${SITE_TABLE}` }, /site\/index\.html:.*names bash on PATH/],
  'drifted site/llms.txt pass count': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('Claude Code alone 48 of 54', 'Claude Code alone 46 of 54') }, /site\/llms\.txt:.*pass counts says 54 of 54, 46 of 54 instead of 54 of 54, 48 of 54/],
  'drifted site/llms.txt passive passes': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('51 of 54 runs passed', '50 of 54 runs passed') }, /site\/llms\.txt:.*passive Sonnet says 50 of 54, 36 of 54 instead of 51 of 54, 36 of 54/],
  'drifted site/llms.txt Sonnet cost': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('64% more than bare', '60% more than bare') }, /site\/llms\.txt:.*Sonnet cost more says 60 instead of 64/],
  'site/llms.txt "N% cheaper" with no source': [{ 'site/llms.txt': `${makeFixture()['site/llms.txt']}\n- 77% cheaper on everything.` }, /site\/llms\.txt:.*"77% cheaper" matches no figure/],
  'site/llms.txt "N% less per passing run" with no source': [{ 'site/llms.txt': `${makeFixture()['site/llms.txt']}\n- 9% less per passing run.` }, /site\/llms\.txt:.*"9% less per passing run" matches no figure/],
  'site/llms.txt with the hooks-only arm still naming bash': [{ 'site/llms.txt': `${makeFixture()['site/llms.txt']}\n- Sonnet 5.5 medium, hooks only: 22% less per passing run.` }, /site\/llms\.txt:.*names bash on PATH/],
  'drifted evals-cost/README.md Sonnet cost': [{ 'evals-cost/README.md': makeFixture()['evals-cost/README.md'].replace('64% more than bare', '60% more than bare') }, /evals-cost\/README\.md:.*Sonnet cost more says 60 instead of 64/],
  'drifted site/bench-savings.svg label': [{ 'site/bench-savings.svg': makeFixture()['site/bench-savings.svg'].replace('−32%', '−31%') }, /site\/bench-savings\.svg:.*bossy cost bar label is 31%, expected 32%/],
  'drifted site/bench-savings.svg bar width': [{ 'site/bench-savings.svg': makeFixture()['site/bench-savings.svg'].replace('width="142.8"', 'width="144.9"') }, /site\/bench-savings\.svg:.*bossy cost bar width is 144\.9, expected 142\.8/],
  'drifted site/demo.svg': [{ 'site/demo.svg': '<svg><tspan>29% cheaper than Claude on this task</tspan></svg>' }, /site\/demo\.svg:.*29 instead of 27/],
  'drifted evals-cost/README.md': [{ 'evals-cost/README.md': makeFixture()['evals-cost/README.md'].replace('18 cases', '16 cases') }, /evals-cost\/README\.md:.*16, 3 instead of 18, 3/],
  'drifted manifest cost claim': [manifests('bossy was 30% cheaper than Claude Code alone on Opus 5.5 high.'), /package\.json: description says 30% cheaper instead of 32%/],
  'manifest cost claim without the baseline': [manifests('bossy was 32% cheaper than Claude Code alone.'), /plugin\.json: description claims 32% cheaper without naming "Opus 5\.5 high"/],
  'manifest descriptions that differ': [{ 'package.json': JSON.stringify({ name: 'bossy', description: 'Something else.' }) }, /plugin descriptions differ/]
};

for (const [label, [override, pattern]] of Object.entries(DRIFT)) {
  test(`fails on ${label}`, () => {
    const result = checkOutcome(checkBenchNumbers, makeFixture(override));
    assert.equal(result.ok, false);
    assert.match(result.detail, pattern);
  });
}

test('fails on a time-saving claim when the time 95% CI crosses 1.0x', () => {
  const readmeResult = checkOutcome(checkBenchNumbers, makeFixture({
    'README.md': readme().replace('Time: within noise', 'Time: time 5% saved')
  }));
  assert.equal(readmeResult.ok, false);
  assert.match(readmeResult.detail, /README\.md:.*time 95% CI crosses 1\.0x/);

  const llmsResult = checkOutcome(checkBenchNumbers, makeFixture({
    'site/llms.txt': makeFixture()['site/llms.txt'].replace('time level within noise', 'time 5% saved')
  }));
  assert.equal(llmsResult.ok, false);
  assert.match(llmsResult.detail, /site\/llms\.txt:.*time 95% CI crosses 1\.0x/);
});

test('allows a time-saving claim when the time 95% CI is strictly below 1.0x', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults('[0.70, 0.92]'),
    'README.md': readme().replace('Time: within noise', 'Time: time 5% saved'),
    'site/llms.txt': makeFixture()['site/llms.txt'].replace('time level within noise', 'time 5% saved')
  }));
  assert.equal(result.ok, true, result.detail);
});

test('fails when evals-cost/RESULTS.md is missing while target files exist', () => {
  const fixture = makeFixture();
  delete fixture['evals-cost/RESULTS.md'];
  const result = checkOutcome(checkBenchNumbers, fixture);
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/RESULTS\.md not found/);
});

test('fails when evals-cost/RESULTS-sonnet.md is missing', () => {
  const fixture = makeFixture();
  delete fixture['evals-cost/RESULTS-sonnet.md'];
  const result = checkOutcome(checkBenchNumbers, fixture);
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/RESULTS-sonnet\.md missing or not parsed/);
});

test('passes when bossy pooled more runs than bare and every target names both run counts', () => {
  const fixture = makeFixture();
  const bothCounts = (text) => text.replaceAll('3 runs each', 'bossy 6, Claude 3 runs each');
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace('18 cases, 3 runs per arm', '18 cases, bare 3, bossy 6 runs per case'),
    'README.md': bothCounts(fixture['README.md']),
    'site/index.html': bothCounts(fixture['site/index.html']),
    'site/llms.txt': bothCounts(fixture['site/llms.txt']),
    'site/bench-savings.svg': bothCounts(fixture['site/bench-savings.svg'])
  }));
  assert.equal(result.ok, true, result.detail);
});

test('fails when bossy pooled more runs than bare but a target names one run count', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace('18 cases, 3 runs per arm', '18 cases, bare 3, bossy 6 runs per case')
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*3 runs each instead of bossy 6, Claude 3 runs each/);
});

test('passes when both unknown-cause bug cases cost less and the targets say so', () => {
  const cheaperBugs = (text) => text.replace('9% and 45% more', '9% and 45% less');
  const fixture = makeFixture();
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults()
      .replace('| 45% more | 3 of 3 | 3 of 3 | 708 |', '| 45% saved | 3 of 3 | 3 of 3 | 708 |')
      .replace('| 9% more | 2 of 3 | 3 of 3 | 630 |', '| 9% saved | 2 of 3 | 3 of 3 | 630 |'),
    'README.md': cheaperBugs(fixture['README.md']).replace('<h3>4 of 18</h3>', '<h3>6 of 18</h3>'),
    'site/llms.txt': cheaperBugs(fixture['site/llms.txt'])
  }));
  assert.equal(result.ok, true, result.detail);
});

test('reads unknown-cause bug costs that go in different directions', () => {
  const fixture = makeFixture();
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace('| 9% more | 2 of 3 | 3 of 3 | 630 |', '| 9% saved | 2 of 3 | 3 of 3 | 630 |'),
    'README.md': fixture['README.md'].replace('9% and 45% more', '9% less and 45% more').replace('<h3>4 of 18</h3>', '<h3>5 of 18</h3>'),
    'site/llms.txt': fixture['site/llms.txt'].replace('9% and 45% more', '9% less and 45% more')
  }));
  assert.equal(result.ok, true, result.detail);
});

test('fails when evals-cost/RESULTS-sonnet.md has no passive arm section', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': SONNET_RESULTS.slice(0, SONNET_RESULTS.indexOf('## Passive arm'))
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/RESULTS-sonnet\.md missing or not parsed/);
});

const PASS_RATE_CLAIMS = {
  'README.md': ['| 54 of 54 vs 48 of 54 |', '| 100% vs 89% |'],
  'site/index.html': ['runs passing every check 54 of 54 against 48 of 54', 'runs passing every check 100% against 89%'],
  'site/llms.txt': ['bossy 54 of 54, Claude Code alone 48 of 54.', 'bossy 100% (54 of 54), Claude Code alone 89% (48 of 54).']
};

for (const [file, [counts, rates]] of Object.entries(PASS_RATE_CLAIMS)) {
  test(`fails on side-by-side pass rates in ${file} while 2 decisive cases are too few`, () => {
    const result = checkOutcome(checkBenchNumbers, makeFixture({ [file]: makeFixture()[file].replace(counts, rates) }));
    assert.equal(result.ok, false);
    assert.match(result.detail, new RegExp(`${file.replace('.', '\\.')}: pass-rate claim ".*89%".*2 decisive cases, at least 6 needed`));
  });
}

test('counts equal pass rates as a tie when the arms ran different run counts', () => {
  const fixture = makeFixture();
  const bothCounts = (text) => text.replaceAll('3 runs each', 'bossy 6, Claude 3 runs each');
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults()
      .replace('18 cases, 3 runs per arm', '18 cases, bare 3, bossy 6 runs per case')
      .replaceAll('| 3 of 3 | 3 of 3 |', '| 3 of 3 | 6 of 6 |'),
    'README.md': bothCounts(fixture['README.md']).replace(PASS_RATE_CLAIMS['README.md'][0], PASS_RATE_CLAIMS['README.md'][1]),
    'site/index.html': bothCounts(fixture['site/index.html']),
    'site/llms.txt': bothCounts(fixture['site/llms.txt']),
    'site/bench-savings.svg': bothCounts(fixture['site/bench-savings.svg'])
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md: pass-rate claim ".*89%".*2 decisive cases, at least 6 needed/);
});

const SIX_WINS = makeResults()
  .replace('| small-rename | 42% more | 100% saved | 26% more | 27% saved | 3 of 3 | 3 of 3 | 0 |', '| small-rename | 42% more | 100% saved | 26% more | 27% saved | 0 of 3 | 3 of 3 | 0 |')
  .replace('| large-rename-option | 14% saved | 100% saved | 44% saved | 49% saved | 3 of 3 | 3 of 3 | 0 |', '| large-rename-option | 14% saved | 100% saved | 44% saved | 49% saved | 1 of 3 | 3 of 3 | 0 |')
  .replace('| large-find-callers | 31% saved | 100% saved | 36% saved | 58% saved | 3 of 3 | 3 of 3 | 0 |', '| large-find-callers | 31% saved | 100% saved | 36% saved | 58% saved | 2 of 3 | 3 of 3 | 0 |')
  .replace('| fix-pagination-bug | 115% more | 11% saved | 214% more | 45% more | 3 of 3 | 3 of 3 | 708 |', '| fix-pagination-bug | 115% more | 11% saved | 214% more | 45% more | 2 of 3 | 3 of 3 | 708 |');

test('does not refuse side-by-side pass rates once 6 cases differ in bossy favour', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': SIX_WINS,
    'README.md': readme().replace('| 54 of 54 vs 48 of 54 |', '| 100% vs 89% |').replace(OPUS_CAVEAT, '- Opus 5.5 high, `/bossy:orchestrate`: pass counts differ on 6 of 18 tasks.')
  }));
  assert.doesNotMatch(result.detail, /pass-rate claim/);
});

test('fails on a cost-saving claim when the cost 95% interval upper end is 1.0x or more', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace('0.67x [0.60, 0.76] n=18', '0.97x [0.80, 1.00] n=18')
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*claims a cost saving while evals-cost\/RESULTS\.md cost 95% interval upper end is 1x/);
});

test('fails when a case pass cell is not in the "N of M" form', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace('| 2 of 3 | 3 of 3 | 630 |', '| 2/3 | 3 of 3 | 630 |')
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/RESULTS\.md/);
});

test('fails on "too few to call a difference" once the sign test shows one', () => {
  const sixDiffer = (text) => text.replaceAll('2 of 18 tasks differ', '6 of 18 tasks differ').replace('differ on 2 of 18 tasks', 'differ on 6 of 18 tasks');
  const fixture = makeFixture();
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': SIX_WINS,
    'README.md': sixDiffer(fixture['README.md']),
    'site/llms.txt': sixDiffer(fixture['site/llms.txt']),
    'site/bench-savings.svg': sixDiffer(fixture['site/bench-savings.svg'])
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*too few to call a difference/);
  assert.match(result.detail, /site\/index\.html:.*too few tasks differ to call a difference/);
});

function passiveSection(rows, pooled) {
  return `## Passive arm

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes passive | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}
${pooled}

Cost per passing run: passive 22% less than bare
`;
}

const SIX_PASSIVE_WINS = SONNET_RESULTS.slice(0, SONNET_RESULTS.indexOf('## Passive arm')) + passiveSection(
  ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => `| case-${name} | 1% more | n/a | 1% more | 1% more | 0 of 3 | 3 of 3 | 0 |`),
  '| pooled | 24% more | n/a | 19% more | 11% more | 36 of 54 | 51 of 54 | 0 |'
);

test('judges each arm\'s pass counts by its own sign test', () => {
  const shownCaveat = '- Sonnet 5.5 medium, hooks only: pass counts differ on 6 of 18 tasks (sign test p = 0.03125).';
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': SIX_PASSIVE_WINS,
    'README.md': readme().replace(PASSIVE_CAVEAT, shownCaveat).replace('; too few tasks differ to call a difference', '')
  }));
  assert.equal(result.ok, true, result.detail);
});

test('fails on "too few to call a difference" for an arm whose sign test shows one', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': SIX_PASSIVE_WINS,
    'README.md': readme().replace('Sonnet 5.5 medium, hooks only: pass counts differ on 1 of 18', 'Sonnet 5.5 medium, hooks only: pass counts differ on 6 of 18')
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md: "too few to call a difference" contradicts evals-cost\/RESULTS-sonnet\.md: 6 decisive cases, sign test p = 0\.03125/);
  assert.doesNotMatch(result.detail, /contradicts evals-cost\/RESULTS\.md/);
});

test('passes with the new site table, a site requirement line without bash and a sourced manifest claim', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'site/index.html': `${makeFixture()['site/index.html'].replace(OLD_SITE_REQUIREMENT, NEW_SITE_REQUIREMENT)}\n${SITE_TABLE}`,
    'site/llms.txt': makeFixture()['site/llms.txt'].replace('Needs git, bash on PATH and node 22 or newer.', 'Needs git and node 22 or newer. Sonnet 5.5 medium, hooks only.'),
    ...manifests('bossy was 32% cheaper than Claude Code alone on Opus 5.5 high.')
  }));
  assert.equal(result.ok, true, result.detail);
});

const SONNET_START_RESULTS = makeResults().replace('Start: claude-opus-5-5 high in both arms. bossy lead', 'Start: bare claude-opus-5-5 high, bossy claude-sonnet-5-5 skill. bossy lead');
const OPUS_CLAIM = 'bossy was 32% cheaper than Claude Code alone on Opus 5.5 high.';

test('fails on an Opus cost claim that hides that bossy started on Sonnet', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'evals-cost/RESULTS.md': SONNET_START_RESULTS, ...manifests(OPUS_CLAIM) }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md: "32% cheaper" against Opus 5\.5 high must say "bossy started on Sonnet 5\.5"/);
  assert.match(result.detail, /package\.json: "32% cheaper" against Opus 5\.5 high must say "bossy started on Sonnet 5\.5"/);
});

test('passes an Opus cost claim that says bossy started on Sonnet', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': SONNET_START_RESULTS,
    'README.md': readme().replace('<sub>18 tasks, 3 runs each</sub>', '<sub>18 tasks, 3 runs each; bossy started on Sonnet 5.5</sub>'),
    ...manifests('bossy was 32% cheaper than Claude Code alone on Opus 5.5 high; bossy started on Sonnet 5.5.')
  }));
  assert.equal(result.ok, true, result.detail);
});

const SONNET_PASSIVE_CLAIMS = {
  'evals-cost/README.md': '- The hooks-only arm (plain prompts, bossy loaded, no command) on Sonnet 5.5 medium cost 11% more per run. Pass counts differ on 6 of 18 tasks (sign test p = 0.03125), too few to call a difference.',
  'site/llms.txt': '- Passive mode on bare Sonnet: pass counts differ on 6 of 18 tasks, too few to call a difference.',
  'site/index.html': '<p class="note">In every row too few tasks differ to call a difference. Full tables: RESULTS.md (Opus) and RESULTS-sonnet.md (Sonnet).</p>'
};

for (const [file, line] of Object.entries(SONNET_PASSIVE_CLAIMS)) {
  test(`judges "${line.slice(0, 40)}" in ${file} against the Sonnet hooks-only arm`, () => {
    const result = checkOutcome(checkBenchNumbers, makeFixture({
      'evals-cost/RESULTS-sonnet.md': SIX_PASSIVE_WINS,
      'README.md': readme().replace(PASSIVE_CAVEAT, '- Sonnet 5.5 medium, hooks only: pass counts differ on 6 of 18 tasks (sign test p = 0.03125).'),
      [file]: `${makeFixture()[file]}\n${line}`
    }));
    assert.equal(result.ok, false);
    assert.match(result.detail, new RegExp(`${file.replace(/[./]/g, '\\$&')}: "too few (tasks differ )?to call a difference" contradicts evals-cost/RESULTS-sonnet\\.md: 6 decisive cases`));
  });
}

test('fails on "too few to call a difference" for the Opus hooks-only arm once its sign test shows one', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS.md': makeResults().replace(OPUS_PASSIVE_SECTION, OPUS_PASSIVE_SECTION.replace('| small-rename | 10% more | 10% more | 15% more | 8% more | 3 of 3 | 3 of 3 | 0 |',
      ['a', 'b', 'c', 'd', 'e'].map((name) => `| case-${name} | 1% more | 1% more | 1% more | 1% more | 0 of 3 | 3 of 3 | 0 |`).join('\n'))),
    'README.md': readme().replace(OPUS_PASSIVE_CAVEAT, OPUS_PASSIVE_CAVEAT.replace('1 of 18', '6 of 18'))
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md: "too few to call a difference" contradicts evals-cost\/RESULTS\.md: 6 decisive cases, sign test p = 0\.03125/);
});

test('fails on a drifted Opus hooks-only benchmark row', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'README.md': readme().replace(OPUS_PASSIVE_ROW, OPUS_PASSIVE_ROW.replace('6% more', '6% less')) }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md:.*benchmark row "Opus 5\.5 high, hooks only" Cost per passing run says 6% less instead of 6% more/);
});

test('fails when evals-cost/RESULTS.md has no Opus passive arm section', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({ 'evals-cost/RESULTS.md': makeResults().replace(OPUS_PASSIVE_SECTION, '') }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /evals-cost\/RESULTS\.md could not be parsed/);
});

const withPassiveCostCi = (ci) => SONNET_RESULTS.replace('Cost per passing run: passive 22% less than bare', `| geometric mean | 1.11x ${ci} n=18 |\n\nCost per passing run: passive 22% less than bare`);

test('refuses a hero per-passing-run saving for an arm with neither a cost saving nor a shown pass difference', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': withPassiveCostCi('[1.03, 1.19]'),
    'README.md': readme().replace(NO_SETUP_HERO, PASSIVE_HERO)
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /README\.md: hero cell "22% less per passing run" for Sonnet 5\.5 medium \+ hooks only rests on a pass gap too small to show: pass counts differ on 1 of 18 tasks \(sign test p = 1\) and the cost 95% interval upper end is 1\.19x/);
  assert.doesNotMatch(result.detail, /hero cell "38% cheaper per passing run"/);
});

test('allows a hero per-passing-run saving once the arm\'s cost 95% interval ends below 1.0x', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': withPassiveCostCi('[0.80, 0.98]'),
    'README.md': `${readme()}\n${PASSIVE_HERO}`
  }));
  assert.equal(result.ok, true, result.detail);
});

test('allows a hero per-passing-run saving once the arm\'s pass difference is shown', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': SIX_PASSIVE_WINS,
    'README.md': `${readme().replace(PASSIVE_CAVEAT, '- Sonnet 5.5 medium, hooks only: pass counts differ on 6 of 18 tasks (sign test p = 0.03125).').replace('; too few tasks differ to call a difference', '')}\n${PASSIVE_HERO.replace('; too few to call a difference', '')}`
  }));
  assert.equal(result.ok, true, result.detail);
});

const LLMS_PASSIVE_SAVING = 'Sonnet 5.5 medium with bossy hooks only (no command), against bare Sonnet 5.5 medium: 22% less per passing run, 11% more per run.';
const llmsWith = (line) => `${makeFixture()['site/llms.txt'].replace('Needs git, bash on PATH and', 'Needs git and')}\n${line}`;

test('refuses a per-passing-run saving in site/llms.txt for an arm with neither a cost saving nor a shown pass difference', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': withPassiveCostCi('[1.03, 1.19]'),
    'site/llms.txt': llmsWith(LLMS_PASSIVE_SAVING).replace('- 32% cheaper.', '- 32% cheaper.\n- 38% less cost per passing run.')
  }));
  assert.equal(result.ok, false);
  assert.match(result.detail, /site\/llms\.txt: "22% less per passing run" for Sonnet 5\.5 medium \+ hooks only rests on a pass gap too small to show: pass counts differ on 1 of 18 tasks \(sign test p = 1\) and the cost 95% interval upper end is 1\.19x/);
  assert.doesNotMatch(result.detail, /"38% less cost per passing run"/);
});

test('allows a per-passing-run saving in site/llms.txt once the arm\'s cost 95% interval ends below 1.0x', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'evals-cost/RESULTS-sonnet.md': withPassiveCostCi('[0.80, 0.98]'),
    'site/llms.txt': llmsWith(LLMS_PASSIVE_SAVING)
  }));
  assert.equal(result.ok, true, result.detail);
});

const PASSIVE_LEAD = '\nSonnet 5.5 medium with bossy hooks only (no command), against bare Sonnet 5.5 medium:';
const LLMS_ATTRIBUTION = {
  'a line naming only Sonnet': ['- Already on Sonnet: bossy cost 64% more than bare Sonnet 5.5 medium and 13% less per passing run.', /"13% less per passing run" for Sonnet 5\.5 medium \+ \/bossy:orchestrate rests on/],
  'a bare bullet under the hooks-only lead': [`${PASSIVE_LEAD}\n- 22% less per passing run.`, /"22% less per passing run" for Sonnet 5\.5 medium \+ hooks only rests on/],
  'a bare bullet after a blank line under the hooks-only lead': [`${PASSIVE_LEAD}\n\n- 22% less per passing run.`, /"22% less per passing run" for Sonnet 5\.5 medium \+ hooks only rests on/],
  '"N% lower cost per passing run"': [`${PASSIVE_LEAD}\n- 22% lower cost per passing run.`, /"22% lower cost per passing run" for Sonnet 5\.5 medium \+ hooks only rests on/],
  '"cost per passing run N% less"': [`${PASSIVE_LEAD}\n- Cost per passing run 22% less.`, /"per passing run 22% less" for Sonnet 5\.5 medium \+ hooks only rests on/],
  '"N% savings per passing run"': [`${PASSIVE_LEAD}\n- 22% savings per passing run.`, /"22% savings per passing run" for Sonnet 5\.5 medium \+ hooks only rests on/],
  'a claim whose own sentence names another arm than the rest of its line': ['- Already on Sonnet: bossy cost 64% more than bare Sonnet 5.5 medium and 13% less per passing run. Hooks-only mode is listed apart.', /"13% less per passing run" for Sonnet 5\.5 medium \+ \/bossy:orchestrate rests on/],
  '"Per passing run: N% less"': [`${PASSIVE_LEAD}\n- Per passing run: 22% less.`, /"Per passing run: 22% less" for Sonnet 5\.5 medium \+ hooks only rests on/],
  '"N% less per-passing-run cost"': [`${PASSIVE_LEAD}\n- 22% less per-passing-run cost.`, /"22% less per-passing-run" for Sonnet 5\.5 medium \+ hooks only rests on/],
  'a claim wrapped across two lines': [`${PASSIVE_LEAD} 22% less\nper passing run.`, /"22% less per passing run" for Sonnet 5\.5 medium \+ hooks only rests on/]
};

for (const [label, [line, pattern]] of Object.entries(LLMS_ATTRIBUTION)) {
  test(`refuses a per-passing-run saving in site/llms.txt on ${label}`, () => {
    const result = checkOutcome(checkBenchNumbers, makeFixture({ 'site/llms.txt': llmsWith(line) }));
    assert.equal(result.ok, false);
    assert.match(result.detail, new RegExp(`site/llms\\.txt: ${pattern.source}`));
  });
}

test('allows an Opus per-passing-run saving in a site/llms.txt list under the Opus lead line', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture({
    'site/llms.txt': makeFixture()['site/llms.txt'].replace('- 32% cheaper.', '- 32% cheaper.\n- 38% less cost per passing run.')
  }));
  assert.equal(result.ok, true, result.detail);
});
