import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBenchNumbers } from '../scripts/checks/bench-numbers.mjs';
import { checkOutcome } from './check-outcome.mjs';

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
`;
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

function makeFixture(overrides = {}) {
  return {
    'evals-cost/RESULTS.md': makeResults(),
    'evals-cost/RESULTS-sonnet.md': SONNET_RESULTS,
    'README.md': [
      '<sub>18 coding tasks, 3 runs each, Opus 5.5 high</sub>',
      '<th width="50%">Claude Code alone · $0.18</th>',
      '<th width="50%">bossy · $0.08</th>',
      '<td align="center" width="33%"><h3>32% cheaper</h3>than Claude Code on Opus 5.5 high<br><sub>18 tasks, 3 runs each</sub></td>',
      '<td align="center" width="33%"><h3>54 of 54 vs 48 of 54</h3>runs passing every check<br><sub>2 of 18 tasks differ: too few to call a difference</sub></td>',
      '<td align="center" width="25%"><h3>38% cheaper</h3>per passing run</td>',
      '<img src="site/demo.svg" alt="Terminal demo: bossy does a small rename itself, 27% cheaper than Claude on this task, then hands it off" width="640">',
      'bossy vs Claude Code alone, both starting on Opus 5.5 high: 18 coding tasks, 3 runs each, list prices (2026-12-06).',
      '<td align="center" width="25%"><h3>4 of 18</h3>tasks cheaper</td>',
      '**92% fewer Opus tokens** over all 18 tasks.',
      'Most jobs stay with the boss: 4 of 18 tasks needed no worker.',
      'The before/after above is large-find-callers: 58% cheaper (dollars are the median per run).',
      'Bare Sonnet passed every check in 32 of 54 runs. It showed a passing test after its edit in 23 of 42 checked runs; bossy showed one in 42. Per passing run, bossy costs 13% less per passing run than bare Sonnet.',
      '| Every check passed on 5 of 18 tasks | 9% and 45% more on unknown-cause bugs (sent to Opus) |',
      '| 49% cheaper on a 12-file rename | 68% more tokens than bare Sonnet 5.5 |',
      '| | 28% more total tokens than Opus, but cheaper ones |',
      'Already on Sonnet 5.5? There bossy costs 64% more.',
      '- bare Opus: 6 of 54 (5 no passing test run, 1 wrong code)',
      '- bossy: 0 of 54',
      'Passive mode on bare Sonnet: 51 of 54 runs passed every check against 36 of 54, 22% less per passing run.'
    ].join('\n'),
    'site/index.html': [
      '<meta name="description" content="It was 32% cheaper than Claude Code alone on 18 eval cases.">',
      '<meta property="og:description" content="32% cheaper than Claude Code alone on 18 eval cases.">',
      '<img class="chart" src="bench-savings.svg" alt="18 coding tasks, 3 runs each: cost 32% lower, runs passing every check 54 of 54 against 48 of 54, too few tasks differ to call a difference">',
      '<img class="demo" src="demo.svg" alt="small rename itself, 27% cheaper than Claude on this task">'
    ].join('\n'),
    'site/llms.txt': [
      'vs Claude Code alone, Opus 5.5 high, 18 cases, 3 runs each, list prices:',
      '- 32% cheaper.',
      '- 92% fewer tokens handled by Opus 5.5 high; all tokens 28% more; time level within noise.',
      '- Runs where every check passed: bossy 54 of 54, Claude Code alone 48 of 54. Only 2 of 18 tasks differ, too few to call a difference.',
      '- 58% cheaper on a question over about 120 modules, 49% cheaper on a rename across 12 files; two small unknown-cause bug fixes cost 9% and 45% more.',
      '- On Sonnet: bossy cost 64% more than bare Sonnet 5.5 medium.',
      '- Passive mode on bare Sonnet: 51 of 54 runs passed every check against 36 of 54, 22% less per passing run.'
    ].join('\n'),
    'site/bench-savings.svg': [
      '<svg aria-label="18 coding tasks, 3 runs each: cost 32% lower, runs passing every check 54 of 54 against 48 of 54">',
      '<text>Opus 5.5 high · 18 tasks · 3 runs each</text>',
      '<rect x="104" y="236" width="142.8" height="34" rx="17"/><text>−32%</text>',
      '<rect x="536" y="184" width="186.9" height="34" rx="17"/><text>48 of 54</text>',
      '<rect x="536" y="236" width="210.0" height="34" rx="17"/><text>54 of 54</text>',
      '<text x="488" y="300">2 of 18 tasks differ: too few to call a difference</text></svg>'
    ].join('\n'),
    'site/demo.svg': '<svg><tspan>27% cheaper than Claude on this task</tspan></svg>',
    'evals-cost/README.md': [
      'With the defaults, 36 case folders x 2 arms x 3 runs = 216 agent runs.',
      '- 18 cases, 3 runs per arm by default.',
      'On all 18 cases bossy cost 64% more than bare Sonnet 5.5 medium.'
    ].join('\n'),
    ...overrides
  };
}

test('passes when all targets match evals-cost/RESULTS.md', () => {
  const result = checkOutcome(checkBenchNumbers, makeFixture());
  assert.equal(result.ok, true, result.detail);
});

const DRIFT = {
  'drifted README hero cost tile': [{ 'README.md': makeFixture()['README.md'].replace('<h3>32% cheaper</h3>', '<h3>35% cheaper</h3>') }, /README\.md:.*hero cost saved says 35 instead of 32/],
  'drifted README hero pass tile': [{ 'README.md': makeFixture()['README.md'].replace('<h3>54 of 54 vs 48 of 54</h3>', '<h3>54 of 54 vs 40 of 54</h3>') }, /README\.md:.*hero pass counts says 54 of 54, 40 of 54 instead of 54 of 54, 48 of 54/],
  'drifted README tasks that differ': [{ 'README.md': makeFixture()['README.md'].replace('2 of 18 tasks differ', '5 of 18 tasks differ') }, /README\.md:.*tasks that differ says 5, 18 instead of 2, 18/],
  'drifted README large-task footnote': [{ 'README.md': makeFixture()['README.md'].replace('large-find-callers: 58% cheaper', 'large-find-callers: 60% cheaper') }, /README\.md:.*large-find-callers saving says 60 instead of 58/],
  'drifted README hero cheaper tasks': [{ 'README.md': makeFixture()['README.md'].replace('<h3>4 of 18</h3>', '<h3>5 of 18</h3>') }, /README\.md:.*hero cheaper tasks says 5, 18 instead of 4, 18/],
  'drifted README tasks passing every check': [{ 'README.md': makeFixture()['README.md'].replace('Every check passed on 5 of 18', 'Every check passed on 6 of 18') }, /README\.md:.*tasks passing every check says 6, 18 instead of 5, 18/],
  'drifted README tasks without a worker': [{ 'README.md': makeFixture()['README.md'].replace('4 of 18 tasks needed no worker', '9 of 18 tasks needed no worker') }, /README\.md:.*tasks without a worker says 9, 18 instead of 4, 18/],
  'drifted README bare Sonnet passing-test runs': [{ 'README.md': makeFixture()['README.md'].replace('edit in 23 of 42', 'edit in 30 of 42') }, /README\.md:.*bare Sonnet passing-test runs says 30, 42 instead of 23, 42/],
  'drifted README bare Sonnet passes': [{ 'README.md': makeFixture()['README.md'].replace('every check in 32 of 54', 'every check in 31 of 54') }, /README\.md:.*bare Sonnet passes says 31 of 54 instead of 32 of 54/],
  'drifted README Sonnet cost per passing run': [{ 'README.md': makeFixture()['README.md'].replace('13% less per passing run', '20% less per passing run') }, /README\.md:.*Sonnet cost per passing run says 20 instead of 13/],
  'drifted README before/after bare cost': [{ 'README.md': makeFixture()['README.md'].replace('Claude Code alone · $0.18', 'Claude Code alone · $0.19') }, /README\.md:.*before\/after bare cost says 0\.19 instead of 0\.18/],
  'drifted README before/after bossy cost': [{ 'README.md': makeFixture()['README.md'].replace('bossy · $0.08', 'bossy · $0.07') }, /README\.md:.*before\/after bossy cost says 0\.07 instead of 0\.08/],
  'drifted README Opus tokens saved': [{ 'README.md': makeFixture()['README.md'].replace('**92% fewer Opus tokens**', '**90% fewer Opus tokens**') }, /README\.md:.*Opus tokens saved says 90 instead of 92/],
  'drifted README hero per-passing-run tile': [{ 'README.md': makeFixture()['README.md'].replace('<h3>38% cheaper</h3>per passing run', '<h3>40% cheaper</h3>per passing run') }, /README\.md:.*hero cost per passing run says 40 instead of 38/],
  'drifted README task count': [{ 'README.md': makeFixture()['README.md'].replace('<sub>18 tasks, 3 runs each', '<sub>16 tasks, 3 runs each') }, /README\.md:.*task count says 16 instead of 18/],
  'drifted README bare failed runs': [{ 'README.md': makeFixture()['README.md'].replace('bare Opus: 6 of 54', 'bare Opus: 5 of 54') }, /README\.md:.*bare failed runs says 5, 54 instead of 6, 54/],
  'drifted README bossy failed runs': [{ 'README.md': makeFixture()['README.md'].replace('bossy: 0 of 54', 'bossy: 1 of 54') }, /README\.md:.*bossy failed runs says 1, 54 instead of 0, 54/],
  'drifted README Sonnet cost': [{ 'README.md': makeFixture()['README.md'].replace('There bossy costs 64% more', 'There bossy costs 60% more') }, /README\.md:.*Sonnet cost more says 60 instead of 64/],
  'drifted README Sonnet tokens': [{ 'README.md': makeFixture()['README.md'].replace('68% more tokens than', '70% more tokens than') }, /README\.md:.*Sonnet tokens more says 70 instead of 68/],
  'drifted README Sonnet passing runs': [{ 'README.md': makeFixture()['README.md'].replace('bossy showed one in 42', 'bossy showed one in 40') }, /README\.md:.*Sonnet passing-test runs says 40 instead of 42/],
  'drifted site/index.html meta': [{ 'site/index.html': makeFixture()['site/index.html'].replace('32% cheaper than Claude Code alone on 18 eval cases', '37% cheaper than Claude Code alone on 18 eval cases') }, /site\/index\.html:.*37, 18 instead of 32, 18/],
  'drifted README passive passes': [{ 'README.md': makeFixture()['README.md'].replace('51 of 54 runs passed', '50 of 54 runs passed') }, /README\.md:.*passive Sonnet says 50 of 54, 36 of 54, 22 instead of 51 of 54, 36 of 54, 22/],
  'drifted README passive cost per passing run': [{ 'README.md': makeFixture()['README.md'].replace('36 of 54, 22% less', '36 of 54, 20% less') }, /README\.md:.*passive Sonnet says 51 of 54, 36 of 54, 20 instead of 51 of 54, 36 of 54, 22/],
  'README unknown-bug costs in the wrong direction': [{ 'README.md': makeFixture()['README.md'].replace('9% and 45% more', '9% and 45% less') }, /README\.md:.*unknown-bug costs say 9% less, 45% less instead of 9% more, 45% more/],
  'drifted site/llms.txt pass count': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('Claude Code alone 48 of 54', 'Claude Code alone 46 of 54') }, /site\/llms\.txt:.*pass counts says 54 of 54, 46 of 54 instead of 54 of 54, 48 of 54/],
  'drifted site/llms.txt passive passes': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('51 of 54 runs passed', '50 of 54 runs passed') }, /site\/llms\.txt:.*passive Sonnet says 50 of 54, 36 of 54, 22 instead of 51 of 54, 36 of 54, 22/],
  'drifted site/llms.txt Sonnet cost': [{ 'site/llms.txt': makeFixture()['site/llms.txt'].replace('64% more than bare', '60% more than bare') }, /site\/llms\.txt:.*Sonnet cost more says 60 instead of 64/],
  'drifted evals-cost/README.md Sonnet cost': [{ 'evals-cost/README.md': makeFixture()['evals-cost/README.md'].replace('64% more than bare', '60% more than bare') }, /evals-cost\/README\.md:.*Sonnet cost more says 60 instead of 64/],
  'drifted site/bench-savings.svg label': [{ 'site/bench-savings.svg': makeFixture()['site/bench-savings.svg'].replace('−32%', '−31%') }, /site\/bench-savings\.svg:.*bossy cost bar label is 31%, expected 32%/],
  'drifted site/bench-savings.svg bar width': [{ 'site/bench-savings.svg': makeFixture()['site/bench-savings.svg'].replace('width="142.8"', 'width="144.9"') }, /site\/bench-savings\.svg:.*bossy cost bar width is 144\.9, expected 142\.8/],
  'drifted site/demo.svg': [{ 'site/demo.svg': '<svg><tspan>29% cheaper than Claude on this task</tspan></svg>' }, /site\/demo\.svg:.*29 instead of 27/],
  'drifted evals-cost/README.md': [{ 'evals-cost/README.md': makeFixture()['evals-cost/README.md'].replace('18 cases', '16 cases') }, /evals-cost\/README\.md:.*16, 3 instead of 18, 3/]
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
    'README.md': makeFixture()['README.md'].replace('but cheaper ones', 'but cheaper ones, time 5% saved')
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
    'README.md': makeFixture()['README.md'].replace('but cheaper ones', 'but cheaper ones, time 5% saved'),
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
  'README.md': ['<h3>54 of 54 vs 48 of 54</h3>runs passing every check', '<h3>100% vs 89%</h3>runs passing every check'],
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
    'README.md': makeFixture()['README.md'].replace('<h3>54 of 54 vs 48 of 54</h3>runs passing every check<br><sub>2 of 18 tasks differ: too few to call a difference</sub>', '<h3>100% vs 89%</h3>runs passing every check<br><sub>6 of 18 tasks differ</sub>')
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
  const sixDiffer = (text) => text.replaceAll('2 of 18 tasks differ', '6 of 18 tasks differ');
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
