import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { tempDir, writeFiles } from './harness.mjs';
import { SCRIPT, project, bench, variantRun, cleanMade, META, run, usage, pair, report, times } from './bench-harness.mjs';

test('a glob that matches no case fails with a message', () => {
  const result = bench(project(), ['--case', 'nothing*']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no case/);
});

test('options that are unknown, inherited, valueless or dash-led fail with exit 2', () => {
  for (const args of [['--fast'], ['--toString'], ['--constructor', 'x'], ['--model', '--yes'], ['--model'], ['--runs', '0'], ['--jobs', '0'], ['--jobs', '9'], ['--jobs', 'x'], ['--max-cost-usd', '0'], ['--max-cost-usd', 'abc'], ['--max-cost-usd', '-3'], ['--max-cost-usd', '10.5'], ['--max-minutes', '0'], ['--max-minutes', 'abc'], ['--max-minutes', '31']]) {
    const result = bench(project(), args);
    assert.equal(result.status, 2, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
    assert.match(result.stderr, /usage: node scripts\/bench\.mjs/);
  }
});

test('a case with no runs after the cost cap stopped the eval shows no runs and NOT MET with the reason', () => {
  const { result, made, usage } = variantRun((aggregate) => {
    aggregate.cases = [];
  }, 2);
  assert.equal(usage.meta.evalStatus, 2);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename\s+no runs/);
  assert.match(result.stdout, /small-rename: no bare runs \(case small-rename\): cost cap stopped the run/);
  assert.match(result.stdout, /^NOT MET$/m);
  cleanMade(made);
});

test('the header names start model, effort, bossy lead, cases, runs, date and claude version', () => {
  const result = report([usage(pair('small-rename', [{}, {}, {}], [{ cost: 0.5 }, { cost: 0.5 }, { cost: 0.5 }]))]);
  assert.match(result.stdout, /^Start: claude-opus-5-5 high in both arms\. bossy lead: claude-sonnet-5-5\. 1 cases, 3 runs per arm, 2026-12-06, claude 9\.9\.9$/m);
});

test('each case row shows tokens, senior tokens, time and cost saved in percent, passes and the largest reply', () => {
  const result = report([usage(pair('small-rename',
    [{ cost: 1, seconds: 100, total: 1000, senior: 1000 }, { cost: 1, seconds: 100, total: 1000, senior: 1000 }],
    [{ cost: 0.6, seconds: 75, total: 500, senior: 100, reply: 300 }, { cost: 0.6, seconds: 75, total: 500, senior: 100, reply: 900, passed: false }]))]);
  assert.match(result.stdout, /small-rename\s+50% saved\s+90% saved\s+25% saved\s+40% saved\s+2 of 2\s+1 of 2\s+900/);
  assert.doesNotMatch(result.stdout, /\$/);
});

test('negative savings print as more, never hidden', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1, seconds: 100, total: 1000 }], [{ cost: 1.5, seconds: 120, total: 1100, senior: 0 }]))]);
  assert.match(result.stdout, /small-rename\s+10% more\s+100% saved\s+20% more\s+50% more/);
});

test('cost saved of at least 20 percent, equal passes and small replies are MET and exit 0', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.8, reply: 2000 }]))]);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /^MET$/m);
});

test('cost saved under 20 percent is NOT MET and exits 1 with the reason', () => {
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.9 }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^NOT MET$/m);
  assert.match(result.stdout, /pooled cost saved is 10%, below 20%/);
});

test('fewer bossy passes than bare passes is NOT MET and names the case', () => {
  const result = report([usage(pair('small-rename', [{}, {}], [{ cost: 0.1 }, { cost: 0.1, passed: false }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: bossy passes 1 of 2 against 2 of 2 bare/);
});

test('a worker reply above 2000 tokens is NOT MET', () => {
  const result = report([usage(pair('small-rename', [{}], [{ cost: 0.1, reply: 2001 }]))]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /largest worker reply is 2001 tokens, above 2000/);
});

test('the pooled line weighs each case by its mean, across cases and files', () => {
  const result = report([
    usage(pair('a', [{ cost: 1 }], [{ cost: 0.5 }])),
    usage([...pair('b', [{ cost: 3 }], [{ cost: 2.5 }]), run('a', 'bare', { cost: 1 })])
  ]);
  assert.match(result.stdout, /^Start: .* 2 cases, 1, 2 runs per arm/m);
  assert.match(result.stdout, /pooled\s+0% saved\s+0% saved\s+0% saved\s+25% saved/);
  assert.match(result.stdout, /^MET$/m);
});

test('a case with no bossy sibling or no bare case is NOT MET and names the missing side', () => {
  const result = report([usage([run('small-rename', 'bare'), run('other-orchestrate', 'bossy')])]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /small-rename: no bossy runs \(case small-rename-orchestrate\)/);
  assert.match(result.stdout, /other: no bare runs \(case other\)/);
});

test('one arm only: the header names that arm and counts its cases, rows show its passes, and one line names the missing arm', () => {
  const bareOnly = report([usage([...pair('a', [{ cost: 1 }, { cost: 1, passed: false }], []), ...pair('b', [{ cost: 1 }, { cost: 1 }], [])], { ...META, startModel: 'claude-sonnet-5-5', effort: 'medium' })]);
  assert.equal(bareOnly.status, 1);
  assert.match(bareOnly.stdout, /^Start: claude-sonnet-5-5 medium in the bare arm only\. 2 cases, 2 runs per arm, /m);
  assert.doesNotMatch(bareOnly.stdout, /bossy lead:/);
  assert.match(bareOnly.stdout, /^a\s+no runs\s+no runs\s+no runs\s+no runs\s+1 of 2\s+no runs\s+no runs$/m);
  assert.match(bareOnly.stdout, /^no bossy runs in these files: pair them with a bossy usage\.json$/m);
  assert.doesNotMatch(bareOnly.stdout, /a: no bossy runs/);
  const bossyOnly = report([usage(pair('a', [], [{ cost: 1 }]))]);
  assert.match(bossyOnly.stdout, /^Start: claude-opus-5-5 high in the bossy arm only\. bossy lead: claude-sonnet-5-5\. 1 cases, 1 runs per arm, /m);
  assert.match(bossyOnly.stdout, /^no bare runs in these files: pair them with a bare usage\.json$/m);
});

test('--markdown writes the header above a GitHub table', () => {
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  const result = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.5 }]))], ['--markdown', target]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RESULTS\.md/);
  const text = fs.readFileSync(target, 'utf8');
  const lines = text.split('\n');
  assert.match(lines[0], /^Start: claude-opus-5-5 high in both arms\./);
  assert.match(text, /^\| Case \| Tokens saved \| Senior tokens saved \| Time saved \| Cost saved \| Passes bare \| Passes bossy \| Largest worker reply \|$/m);
  assert.match(text, /^\|( ?-+ ?\|){8}$/m);
  assert.match(text, /^\| small-rename \| 0% saved \| 0% saved \| 0% saved \| 50% saved \| 1 of 1 \| 1 of 1 \| 0 \|$/m);
  assert.match(text, /^\| pooled \|/m);
});

test('no argument and an unreadable file fail with a message', () => {
  const none = spawnSync(process.execPath, [SCRIPT, 'report'], { encoding: 'utf8' });
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, /usage: node scripts\/bench\.mjs report/);
  const missing = spawnSync(process.execPath, [SCRIPT, 'report', path.join(tempDir('report-'), 'nope.json')], { encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /nope\.json/);
});

test('a usage file with no runs fails instead of printing MET', () => {
  const result = report(['{}']);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /^MET$/m);
});

const RATIO_RUNS = [
  ...[1, 3, 2].map((cost) => run('a', 'bare', { cost, total: 1000, output: [100, 300, 200][cost - 1], turns: 10 })),
  run('a-orchestrate', 'bossy', { cost: 1, total: 500, output: 100, turns: 5 }),
  run('b', 'bare', { cost: 4, total: 1000, output: 400, turns: 10 }),
  run('b', 'bare', { cost: 4, total: 1000, output: 400, turns: 10 }),
  run('b-orchestrate', 'bossy', { cost: 1, total: 250, output: 400, turns: 5 }),
  run('b-orchestrate', 'bossy', { cost: 1, total: 250, output: 400, turns: 15 })
];

test('the ratio block shows per case the medians and bossy/bare ratio, and the geometric mean with a seeded bootstrap interval', () => {
  const result = report([usage(RATIO_RUNS)]);
  const block = result.stdout.slice(result.stdout.indexOf('Median of runs per case'));
  assert.match(block, /^a\s+2 \/ 1 = 0\.50x\s+1000 \/ 500 = 0\.50x\s+200 \/ 100 = 0\.50x\s+10 \/ 5 = 0\.50x\s+100 \/ 100 = 1\.00x$/m);
  assert.match(block, /^b\s+4 \/ 1 = 0\.25x\s+1000 \/ 250 = 0\.25x\s+400 \/ 400 = 1\.00x\s+10 \/ 10 = 1\.00x\s+100 \/ 100 = 1\.00x$/m);
  assert.match(block, /^geometric mean\s+0\.35x \[0\.25, 0\.50\] n=2\s+0\.35x \[0\.25, 0\.50\] n=2\s+0\.71x \[0\.50, 1\.00\] n=2\s+0\.71x \[0\.50, 1\.00\] n=2\s+1\.00x \[1\.00, 1\.00\] n=2$/m);
  assert.equal(report([usage(RATIO_RUNS)]).stdout, result.stdout);
  assert.match(result.stdout, /^pooled\s/m);
});

test('--markdown also writes the ratio block, and a run with no data shows no data in it', () => {
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  const broken = RATIO_RUNS.map((entry) => (entry.case === 'b' ? { ...entry, costUsd: undefined } : entry));
  report([usage(broken)], ['--markdown', target]);
  const text = fs.readFileSync(target, 'utf8');
  assert.match(text, /^\| Case \| Cost \| Total tokens \| Output tokens \| Turns \| Time \|$/m);
  assert.match(text, /^\| b \| no data \| 1000 \/ 250 = 0\.25x \|/m);
  assert.match(text, /^\| geometric mean \| 0\.50x \[0\.50, 0\.50\] n=1 \|/m);
});

test('start per arm: the header names each arm when the files start differently and says both arms when they match', () => {
  const bareFile = usage(pair('small-rename', [{ cost: 1 }], []), { ...META, startModel: 'claude-sonnet-5-5', effort: 'medium' });
  const bossyFile = usage(pair('small-rename', [], [{ cost: 0.5 }]));
  const differs = report([bareFile, bossyFile]);
  assert.match(differs.stdout, /^Start: bare claude-sonnet-5-5 medium, bossy claude-opus-5-5 high\. bossy lead: claude-sonnet-5-5\. 1 cases, 1 runs per arm, /m);
  assert.doesNotMatch(differs.stdout, /in both arms/);
  const same = report([usage(pair('small-rename', [{ cost: 1 }], [])), bossyFile]);
  assert.match(same.stdout, /^Start: claude-opus-5-5 high in both arms\. bossy lead:/m);
});

test('cost per passing run: each arm total cost over its passing runs, in percent, under the table and in the markdown file', () => {
  const less = report([usage(pair('small-rename', [{ cost: 1 }, { cost: 1 }], [{ cost: 0.6 }, { cost: 0.6 }, { cost: 0.6, passed: false }]))]);
  assert.match(less.stdout, /^Cost per passing run: bossy 10% less than bare$/m);
  assert.ok(less.stdout.indexOf('pooled') < less.stdout.indexOf('Cost per passing run'));
  assert.doesNotMatch(less.stdout, /\$/);
  const more = report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 1.5 }]))]);
  assert.match(more.stdout, /^Cost per passing run: bossy 50% more than bare$/m);
  const target = path.join(tempDir('report-'), 'RESULTS.md');
  report([usage(pair('small-rename', [{ cost: 1 }], [{ cost: 0.6 }]))], ['--markdown', target]);
  assert.match(fs.readFileSync(target, 'utf8'), /^Cost per passing run: bossy 40% less than bare$/m);
  const missing = report([usage(pair('small-rename', [{ cost: 1 }, { cost: 1 }], [{ cost: 0.6 }, { cost: null }]))]);
  assert.match(missing.stdout, /^Cost per passing run: no data$/m);
});

test('the header names each arm\'s runs per case when bossy pooled more runs than bare', () => {
  const result = report([usage(pair('a', [{ cost: 1 }], [{ cost: 0.5 }, { cost: 0.5 }]))]);
  assert.match(result.stdout, /^Start: .* 1 cases, bare 1, bossy 2 runs per case, /m);
});

test('report refuses to pool runs whose case hashes differ, names the cases and prints no table', () => {
  const hashed = (hashes) => usage(pair('a', [{}], [{}]).concat(pair('b', [{}], [{}])), { ...META, caseHashes: hashes });
  const result = report([
    hashed({ a: 'aaaa', 'a-orchestrate': 'a2', b: 'bbbb', 'b-orchestrate': 'b2' }),
    hashed({ a: 'aaaa', 'a-orchestrate': 'a3', b: 'bb99', 'b-orchestrate': 'b2' })
  ]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /case hashes differ/);
  assert.match(result.stderr, /\ba-orchestrate\b/);
  assert.match(result.stderr, /\bb\b/);
  assert.doesNotMatch(result.stderr, /^a$/m);
  assert.equal(result.stdout, '');
});

test('report pools runs with equal hashes and shows runs without a hash as unknown', () => {
  const same = report([
    usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } }),
    usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } })
  ]);
  assert.equal(same.status, 0, same.stderr);
  assert.doesNotMatch(same.stdout, /unknown/);
  const legacy = report([usage(pair('a', [{}], [{ cost: 0.5 }]), { ...META, caseHashes: { a: 'aaaa', 'a-orchestrate': 'a2' } }), usage(pair('a', [{}], [{ cost: 0.5 }]))]);
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.match(legacy.stdout, /^Case versions unknown \(no hash in the usage file\): a, a-orchestrate$/m);
});

const passiveFiles = (bare, passive, hashes = { a: 'aaaa' }) => [
  usage(bare.map((options) => run('a', 'bare', options)), { ...META, caseHashes: hashes }),
  usage(passive.map((options) => run('a', 'passive', options)), { ...META, caseHashes: { a: 'aaaa' } })
];

test('report pairs a passive usage.json with a saved bare one by case name and gates on passes, not on cost', () => {
  const result = report(passiveFiles([{ cost: 1 }, { cost: 1 }], [{ cost: 1.1 }, { cost: 1.1 }]));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Start: claude-opus-5-5 high in both arms\. 1 cases, 2 runs per arm, /m);
  assert.doesNotMatch(result.stdout, /bossy/);
  assert.match(result.stdout, /^Case\s.*Passes bare\s+Passes passive\s/m);
  assert.match(result.stdout, /^a\s.*10% more\s+2 of 2\s+2 of 2/m);
  assert.match(result.stdout, /^Cost per passing run: passive 10% more than bare$/m);
  assert.match(result.stdout, /^MET$/m);
  const lost = report(passiveFiles([{}, {}], [{}, { passed: false }]));
  assert.equal(lost.status, 1);
  assert.match(lost.stdout, /^a: passive passes 1 of 2 against 2 of 2 bare$/m);
});

test('report refuses a passive and bare pair whose case hashes differ, and leaves out bossy runs when passive runs are present', () => {
  const differ = report(passiveFiles([{}], [{}], { a: 'a999' }));
  assert.equal(differ.status, 2);
  assert.match(differ.stderr, /case hashes differ.*\ba\b/);
  const mixed = report([usage(pair('a', [{ cost: 1 }], [{ cost: 0.1 }])), usage([run('a', 'passive', { cost: 1.2 })])]);
  assert.equal(mixed.status, 0, mixed.stdout + mixed.stderr);
  assert.match(mixed.stdout, /^a\s.*20% more\s+1 of 1\s+1 of 1/m);
  assert.doesNotMatch(mixed.stdout, /bossy/);
});

test('report sets a bare-passive file against a bossy file: the bare runs against the bossy runs, the passive runs left out', () => {
  const result = report([usage([run('a', 'bare', { cost: 1 }), run('a', 'passive', { cost: 1.2 })]), usage([run('a-orchestrate', 'bossy', { cost: 0.5 })])]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^Case\s.*Passes bare\s+Passes bossy\s/m);
  assert.match(result.stdout, /^Cost per passing run: bossy 50% less than bare$/m);
  assert.doesNotMatch(result.stdout, /passive/);
});

function compare(base, candidate, extra = []) {
  const root = tempDir('compare-');
  const sideFiles = (texts, prefix) => texts.map((text, index) => [`${prefix}-${index}.json`, text]);
  const all = [...sideFiles(base, 'base'), ...sideFiles(candidate, 'candidate')];
  writeFiles(root, Object.fromEntries(all));
  const paths = (prefix, texts) => texts.map((_, index) => path.join(root, `${prefix}-${index}.json`));
  return spawnSync(process.execPath, [SCRIPT, 'compare', '--base', ...paths('base', base), '--candidate', ...paths('candidate', candidate), ...extra], { encoding: 'utf8' });
}

const bossyRuns = (name, options) => options.map((entry) => run(`${name}-orchestrate`, 'bossy', entry));

const side = (cases) => usage(Object.entries(cases).flatMap(([name, options]) => bossyRuns(name, options)));

const verdictOf = (result) => result.stdout.trim().split('\n').at(-1);

test('compare: BEATS by the interval when every case is cheaper per passing run, and a case with no base pass is left out of the ratio by name', () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries([...names.map((name) => [name, times(3, { cost: 1 })]), ['e', times(3, { cost: 1, passed: false })]]);
  const candidate = Object.fromEntries([...names.map((name) => [name, times(3, { cost: 0.5 })]), ['e', times(3, { cost: 1 })]]);
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(verdictOf(result), 'VERDICT: BEATS');
  assert.match(result.stdout, /^Cost per passing run, candidate \/ base: 0\.50x \[0\.50, 0\.50\] n=4/m);
  assert.match(result.stdout, /^Left out of the cost per passing run ratio \(no pass on a side\): e-orchestrate$/m);
  assert.match(result.stdout, /^a-orchestrate\s+3 of 3\s+3 of 3/m);
});

test('compare: BEATS by the sign test alone when the interval still holds 1', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name) => [name, times(3, { cost: name === 'j' ? 5 : 0.97 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /candidate wins 9, base wins 1, 10 decisive cases, p = 0\.0215/);
  assert.equal(verdictOf(result), 'VERDICT: BEATS');
  const ratio = result.stdout.match(/^Cost per passing run, candidate \/ base: [\d.]+x \[([\d.]+), ([\d.]+)\]/m);
  assert.ok(Number(ratio[1]) < 1 && Number(ratio[2]) > 1, ratio[0]);
});

test('compare: NOT WORSE when the cases split evenly and no case passes in a smaller share', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name, index) => [name, times(3, { cost: index < 3 ? 0.8 : 1.25 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(verdictOf(result), 'VERDICT: NOT WORSE');
});

const sharePair = () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = { ...base, a: [{ cost: 1 }, { cost: 1 }, { cost: 1, passed: false }] };
  return [[side(base)], [side(candidate)]];
};

test('compare: WORSE by a smaller share names the case and shows worse in its row', () => {
  const result = compare(...sharePair());
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^a-orchestrate\s+3 of 3\s+2 of 3.*\bworse$/m);
  assert.equal(verdictOf(result), 'VERDICT: WORSE (worse cases: a-orchestrate)');
});

test('compare: WORSE by an interval wholly above 1 says the interval decided', () => {
  const names = ['a', 'b', 'c', 'd'];
  const base = Object.fromEntries(names.map((name) => [name, times(3, { cost: 1 })]));
  const candidate = Object.fromEntries(names.map((name) => [name, times(3, { cost: 2 })]));
  const result = compare([side(base)], [side(candidate)]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(verdictOf(result), /^VERDICT: WORSE \(.*interval/);
});

test('compare: exit 2 when case hashes differ within or across the sides', () => {
  const rows = [...bossyRuns('a', [{}]), ...bossyRuns('b', [{}])];
  const hashed = (hashes) => usage(rows, { ...META, caseHashes: hashes });
  const across = compare([hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' })], [hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b2' })]);
  assert.equal(across.status, 2);
  assert.match(across.stderr, /case hashes differ.*b-orchestrate/);
  assert.equal(across.stdout, '');
  const within = compare([hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' }), hashed({ 'a-orchestrate': 'a9', 'b-orchestrate': 'b1' })], [hashed({ 'a-orchestrate': 'a1', 'b-orchestrate': 'b1' })]);
  assert.equal(within.status, 2);
  assert.match(within.stderr, /case hashes differ.*a-orchestrate/);
});

test('compare: exit 2 when one side lacks a case the other has', () => {
  const result = compare([side({ a: [{}], b: [{}] })], [side({ a: [{}] })]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /b-orchestrate/);
  assert.equal(result.stdout, '');
});

test('compare: a worse case named in --cleared no longer decides and prints cleared, and a name that is no case is exit 2', () => {
  const plain = compare(...sharePair());
  assert.equal(verdictOf(plain), 'VERDICT: WORSE (worse cases: a-orchestrate)');
  const cleared = compare(...sharePair(), ['--cleared', 'a-orchestrate']);
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.match(cleared.stdout, /^a-orchestrate\s+3 of 3\s+2 of 3.*\bcleared$/m);
  assert.equal(verdictOf(cleared), 'VERDICT: NOT WORSE');
  const bad = compare(...sharePair(), ['--cleared', 'nope']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /nope/);
});

test('compare: the same file on both sides is NOT WORSE with a ratio of 1', () => {
  const file = side({ a: times(3, { cost: 1 }), b: times(3, { cost: 2 }), c: times(3, { cost: 0.5 }) });
  const result = compare([file], [file]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Cost per passing run, candidate \/ base: 1\.00x \[1\.00, 1\.00\] n=3/m);
  assert.match(result.stdout, /^Cost per run, candidate \/ base: 1\.00x \[1\.00, 1\.00\] n=3/m);
  assert.equal(verdictOf(result), 'VERDICT: NOT WORSE');
});

test('report shows the median lines added and removed per case and arm, and n/a where a usage file lacks them', () => {
  const lines = (linesAdded, linesRemoved) => ({ linesAdded, linesRemoved });
  const bossy = pair('small-rename', [], [{}, {}, {}]).map((entry, index) => ({ ...entry, ...lines([1, 9, 4][index], [0, 2, 8][index]) }));
  const result = report([usage(pair('small-rename', [{}, {}, {}], [])), usage(bossy)]);
  assert.match(result.stdout, /^Case\s+Lines bare\s+Lines bossy\nsmall-rename\s+n\/a\s+\+4 -2$/m);
});
