import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir } from './harness.mjs';
import { stepUp } from '../scripts/lib/route-table.mjs';
import { BUILD, isoDay, newLog, scriptRunner } from './route-memory-helpers.mjs';

const run = scriptRunner('scripts/route-memory.mjs');

const CHECK = 'Check the finished work';
const FIND = 'Find a file or a fact';
const DIAGNOSE = 'Diagnose an unknown failure';
const CRITICAL = 'Diagnose at a critical boundary or decide an architecture';

const PLAIN = ['--judgment', 'no'];
const keep = (text) => text;

function runWithAgents({ orchestrator = keep, builder = keep, researcher = keep, checker = keep, routes = keep }, log, ...args) {
  const root = tempDir('route-memory-root-');
  fs.cpSync(path.join(REPOSITORY_ROOT, 'scripts/lib'), path.join(root, 'scripts/lib'), { recursive: true });
  fs.copyFileSync(path.join(REPOSITORY_ROOT, 'scripts/route-memory.mjs'), path.join(root, 'scripts/route-memory.mjs'));
  fs.mkdirSync(path.join(root, 'agents'));
  const routesPath = path.join(root, 'scripts/lib/routes.json');
  fs.writeFileSync(routesPath, routes(fs.readFileSync(routesPath, 'utf8')));
  for (const [name, change] of [['orchestrator', orchestrator], ['builder', builder], ['researcher', researcher], ['checker', checker]]) {
    fs.writeFileSync(path.join(root, `agents/${name}.md`), change(fs.readFileSync(path.join(REPOSITORY_ROOT, `agents/${name}.md`), 'utf8')));
  }
  return spawnSync(process.execPath, [path.join(root, 'scripts/route-memory.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, BOSSY_ROUTE_MEMORY: log } });
}

function seed(log, { kind = FIND, domain = 'backend', band = 2, pair, outcome, tokens = 1000, cost, turns, count = 1, daysAgo = 0 }) {
  const [model, effort] = pair.split('/');
  const entry = { date: isoDay(daysAgo), kind, domain, band, model, effort, judgment: 'no', proof: 'full', outcome, cause: outcome === 'pass' ? '' : 'seeded', tokens: tokens || undefined, cost, turns };
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, `${JSON.stringify(entry)}\n`.repeat(count));
}

function pick(log, kind = FIND, domain = 'backend', band = 2) {
  const result = run(log, 'pick', kind, domain, String(band), ...PLAIN);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('pick routes a kind, a domain and a band outside the lists to a safe pair, naming the reason', () => {
  const log = newLog();
  for (const [args, pair, pattern] of [[['Build a clear task', 'backend', '1'], 'opus medium', /judgment work/], [['Find security vulnerabilities', 'devops', '1'], 'opus high', /costly domain devops/], ...['7', '4', 'x', ''].map((band) => [[FIND, 'backend', band], 'haiku medium', /mean turns of band 3/])]) {
    const result = run(log, 'pick', ...args, ...PLAIN, '--why');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.split('\n')[0], pair);
    assert.match(result.stdout, pattern);
  }
});

test('pick refuses the Build and Diagnose kinds and names the bossy route call', () => {
  for (const kind of [BUILD, 'Build a hard script or hook', DIAGNOSE, CRITICAL, 'Build a harder or longer task']) {
    const result = run(newLog(), 'pick', kind, 'backend', '2', ...PLAIN);
    assert.equal(result.status, 1, kind);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /bossy route "(Build|Diagnose) [^"]+" backend/);
  }
});

test('the domains are the list in routes.json', () => {
  const change = (text) => text.replace('"docs", "other"', '"docs", "mobile"');
  const log = newLog();
  seed(log, { pair: 'sonnet/high', outcome: 'pass', count: 2 });
  assert.equal(runWithAgents({ routes: change }, log, 'pick', FIND, 'mobile', '2', ...PLAIN).stdout.trim(), 'sonnet medium');
  assert.equal(runWithAgents({ routes: change }, log, 'pick', FIND, 'other', '2', ...PLAIN).stdout.trim(), 'haiku medium');
});

test('the ladder is the ladder of routes.json and two model-fails step up with stepUp (Decision 10)', () => {
  const { ladder } = JSON.parse(fs.readFileSync(path.join(REPOSITORY_ROOT, 'scripts/lib/routes.json'), 'utf8'));
  assert.equal(ladder.length, 10);
  ladder.forEach((pair) => {
    const log = newLog();
    seed(log, { kind: FIND, pair, outcome: 'model-fail', count: 2 });
    assert.equal(pick(log, FIND), (stepUp(pair) ?? pair).replace('/', ' '));
  });
});

const at = (pair, outcome, more = {}) => ({ pair, outcome, ...more });
const UP = { count: 2 };

const PICKS = {
  'an empty log prints the Route default of the kind, as one line': [[[], 'haiku medium'], [[], 'opus medium', [CHECK]]],
  'lines whose pair is off the ladder are skipped': [
    [[at('opus/max', 'pass', { count: 3 }), at('fable/high', 'model-fail', { count: 3 })], 'haiku medium'],
    [[at('opus/high', 'pass', UP)], 'opus medium']
  ],
  '2 passes make a pair good and the pick steps one lower to explore (Decision 10)': [[[at('opus/medium', 'pass', UP)], 'opus low']],
  '1 pass is not enough': [[[at('opus/xhigh', 'pass')], 'haiku medium']],
  '2 passes on two different pairs make no pair good': [[[at('opus/xhigh', 'pass'), at('haiku/low', 'pass')], 'haiku medium']],
  'a pair with 2 passes and 2 model-fails is not good': [[[at('opus/high', 'pass', UP), at('opus/high', 'model-fail', UP)], 'opus xhigh']],
  'the lower step is skipped when that pair is too-weak (Decision 10)': [[[at('opus/medium', 'pass', UP), at('opus/low', 'model-fail', UP)], 'opus medium']],
  'a lower pair with 1 pass is still explored': [[[at('opus/high', 'pass', UP), at('opus/medium', 'pass')], 'opus medium']],
  'the lowest rung has no step lower': [[[at('haiku/low', 'pass', { ...UP, kind: FIND })], 'haiku low', [FIND]]],
  'cost per pass ranks above the ladder, so more tokens at a lower cost wins': [
    [[at('opus/high', 'pass', { ...UP, tokens: 90000, cost: 0.1 }), at('sonnet/high', 'pass', { ...UP, tokens: 20000, cost: 0.5 }), at('opus/medium', 'model-fail', UP)], 'opus high']
  ],
  'split follows the mean tokens, whatever the cost': [[[at('opus/high', 'pass', { ...UP, tokens: 150000, cost: 0.01 }), at('opus/medium', 'model-fail', UP)], 'opus high split']],
  'a dearer rung that is cheaper per pass beats a lower good pair (Decision 10)': [
    [[at('sonnet/high', 'pass', { ...UP, tokens: 100000, cost: 0.4 }), at('opus/medium', 'pass', { ...UP, cost: 0.2 }), at('opus/low', 'model-fail', UP)], 'opus medium']
  ],
  'the same cost per pass keeps the lower rung': [
    [[at('sonnet/high', 'pass', { ...UP, cost: 0.2 }), at('opus/high', 'pass', { ...UP, cost: 0.2 }), at('sonnet/medium', 'model-fail', UP)], 'sonnet high']
  ],
  'model-fail cost counts in the cost per pass (Decision 10)': [
    [[at('sonnet/high', 'pass', { count: 3, cost: 0.01 }), at('sonnet/high', 'model-fail', { ...UP, cost: 0.05 }), at('opus/medium', 'pass', { ...UP, cost: 0.02 }), at('opus/low', 'model-fail', UP)], 'opus medium']
  ],
  'cost per pass divides the cost of every run by the passes only': [
    [[at('sonnet/high', 'pass', { count: 4, cost: 0.01 }), at('sonnet/high', 'model-fail', { cost: 0.01 }), at('opus/medium', 'pass', { ...UP, cost: 0.02 }), at('sonnet/medium', 'model-fail', UP)], 'sonnet high']
  ],
  'an attempt without cost takes the mean of the pair (Decision 10)': [
    [[at('sonnet/high', 'pass', { ...UP, cost: 0.04 }), at('sonnet/high', 'pass', { tokens: 0 }), at('opus/medium', 'pass', { ...UP, cost: 0.03 }), at('opus/low', 'model-fail', UP)], 'opus medium']
  ],
  'one good pair without cost makes the ranking fall back to ladder order': [
    [[at('haiku/medium', 'pass', { ...UP, tokens: 0, kind: FIND }), at('opus/xhigh', 'pass', { ...UP, cost: 50, kind: FIND })], 'haiku low', [FIND]]
  ],
  'costs that are all unknown fall back to ladder order': [
    [[at('opus/high', 'pass', { ...UP, tokens: 0 }), at('sonnet/high', 'pass', { ...UP, tokens: 0 }), at('sonnet/medium', 'model-fail', UP)], 'sonnet high']
  ],
  'no good pair at kind+domain+band falls back to kind+band, where one pass is skipped': [
    [[at('opus/high', 'pass', { ...UP, domain: 'data' }), at('haiku/low', 'pass')], 'opus medium']
  ],
  'the specific level wins when it holds a good pair': [[[at('haiku/low', 'pass', { count: 5, domain: 'data' }), at('opus/xhigh', 'pass', UP)], 'opus high']],
  'a task of another band falls back to the kind level': [
    [[at('sonnet/medium', 'pass', { ...UP, domain: 'docs', band: 1, kind: FIND }), at('opus/xhigh', 'pass', { count: 4 })], 'sonnet low', [FIND, 'backend', 3]]
  ],
  'security takes no pick from another domain or band': [
    [[at('opus/high', 'pass', { ...UP, domain: 'backend', kind: FIND }), at('opus/high', 'pass', { ...UP, domain: 'security', band: 3, kind: FIND })], 'haiku medium', [FIND, 'security', 2]],
    [[at('opus/high', 'pass', { ...UP, domain: 'security', kind: FIND })], 'opus medium', [FIND, 'security', 2]]
  ],
  'data takes no pick from another domain or band': [
    [[at('opus/high', 'pass', { ...UP, domain: 'backend', kind: FIND }), at('opus/high', 'pass', { ...UP, domain: 'data', band: 3, kind: FIND })], 'haiku medium', [FIND, 'data', 2]],
    [[at('opus/high', 'pass', { ...UP, domain: 'data', kind: FIND })], 'opus medium', [FIND, 'data', 2]]
  ],
  'a coarser level never sets split from the tokens of other bands': [
    [[at('sonnet/high', 'pass', { ...UP, tokens: 150000, band: 3 })], 'sonnet medium', [FIND, 'backend', 1]]
  ],
  'a level with only one-pass pairs or brief-fails falls through to the coarser level': [
    [[at('haiku/low', 'pass', { count: 5, domain: 'data', kind: FIND }), at('sonnet/high', 'pass', { domain: 'frontend', kind: FIND }), at('opus/high', 'pass', { domain: 'frontend', kind: FIND }), at('sonnet/high', 'brief-fail', { count: 4, kind: FIND })], 'haiku low', [FIND, 'frontend', 2]]
  ],
  'Check the finished work never steps below its pair (Decision 10)': [
    [[at('opus/medium', 'pass', { count: 3, kind: CHECK })], 'opus medium', [CHECK]],
    [[at('opus/medium', 'pass', { count: 3 })], 'opus low']
  ],
  'Check the finished work keeps a good pair above its default': [[[at('opus/high', 'pass', { ...UP, kind: CHECK })], 'opus high', [CHECK]]],
  'a too-weak pair sends the pick one step above its highest too-weak pair': [
    [[at('haiku/medium', 'model-fail', { ...UP, kind: FIND })], 'haiku high', [FIND]],
    [[at('haiku/high', 'model-fail', { ...UP, kind: FIND })], 'sonnet medium', [FIND]],
    [[at('sonnet/medium', 'model-fail', { ...UP, kind: FIND }), at('sonnet/medium', 'pass', { kind: FIND })], 'sonnet high', [FIND]]
  ],
  'a too-weak pair never sends the Check pick below its Route default': [
    [[at('haiku/low', 'model-fail', { ...UP, kind: CHECK })], 'opus medium', [CHECK]]
  ],
  'a pair is too weak only from 2 model-fails': [
    [[at('sonnet/high', 'model-fail')], 'haiku medium'],
    [[at('sonnet/high', 'model-fail')], 'opus medium']
  ],
  'stepping up caps at opus/xhigh': [[[at('opus/xhigh', 'model-fail', UP)], 'opus xhigh']],
  'a too-weak pair above the default still sets the start': [[[at('sonnet/medium', 'model-fail', { ...UP, kind: FIND })], 'sonnet high', [FIND]]],
  'brief-fail and env-fail never count for or against a pair': [
    [[at('sonnet/high', 'pass', UP), at('sonnet/high', 'brief-fail', { count: 5, tokens: 900000 }), at('sonnet/high', 'env-fail', { count: 3, tokens: 900000 }), at('sonnet/medium', 'brief-fail', { count: 4 })], 'sonnet medium']
  ],
  'accepted-risk never counts as a pass or a model-fail': [
    [[at('sonnet/high', 'accepted-risk', { count: 5 }), at('opus/medium', 'accepted-risk', { count: 5 })], 'haiku medium'],
    [[at('sonnet/high', 'pass', UP), at('sonnet/high', 'accepted-risk', { count: 5 }), at('sonnet/medium', 'accepted-risk', { count: 4 })], 'sonnet medium']
  ],
  'a log with only brief-fail and env-fail lines gives the Route default': [[[at('haiku/low', 'brief-fail', { count: 3 }), at('haiku/low', 'env-fail', { count: 3 })], 'haiku medium']],
  'lines older than 90 days are ignored and lines of 89 days count': [
    [[at('opus/high', 'pass', { count: 4, daysAgo: 91 })], 'haiku medium'],
    [[at('opus/high', 'pass', { ...UP, daysAgo: 89 })], 'opus medium']
  ],
  'split needs a mean of more than 100000 tokens per attempt': [
    [[at('sonnet/high', 'pass', { tokens: 60000 }), at('sonnet/high', 'pass', { tokens: 140000 }), at('sonnet/medium', 'model-fail', UP)], 'sonnet high'],
    [[at('sonnet/high', 'pass', { tokens: 160000 })], 'sonnet high split']
  ],
  'model-fail tokens count in the mean that decides split': [
    [[at('sonnet/high', 'pass', { ...UP, tokens: 50000 }), at('sonnet/high', 'model-fail', { tokens: 900000 }), at('sonnet/medium', 'model-fail', UP)], 'sonnet high split']
  ],
  'a step down with no data of its own takes split from the anchor pair': [
    [[at('opus/high', 'pass', { ...UP, tokens: 150000 }), at('opus/medium', 'pass', { tokens: 0 })], 'opus medium split']
  ],
  'haiku splits above 80000 tokens to stay below its 100k price step': [
    [[at('haiku/high', 'pass', { ...UP, tokens: 80000, kind: FIND }), at('haiku/medium', 'model-fail', { ...UP, kind: FIND })], 'haiku high', [FIND]],
    [[at('haiku/high', 'pass', { tokens: 85000, kind: FIND })], 'haiku high split', [FIND]]
  ],
  'split when runs of the kind, of any outcome, take at least 80% of the maxTurns of its agent on average': [
    [[at('sonnet/high', 'brief-fail', { count: 3, turns: 55 })], 'haiku medium split'],
    [[at('opus/high', 'pass', { ...UP, turns: 48, kind: CHECK }), at('opus/high', 'env-fail', { turns: 48, kind: CHECK })], 'opus high split', [CHECK]]
  ],
  'a mean of 20 turns gives no split': [[[at('sonnet/high', 'brief-fail', { count: 3, turns: 20 })], 'haiku medium']],
  'turns of another kind give no split': [[[at('sonnet/high', 'brief-fail', { count: 3, turns: 55, kind: CHECK })], 'haiku medium']],
  'rows without turns are left out of the turn mean': [
    [[at('sonnet/high', 'brief-fail', { count: 3 })], 'haiku medium'],
    [[at('sonnet/high', 'brief-fail', { turns: 55 })], 'haiku medium split']
  ]
};

for (const [label, steps] of Object.entries(PICKS)) {
  test(`pick: ${label}`, () => {
    const log = newLog();
    for (const [entries, expected, query = []] of steps) {
      entries.forEach((entry) => seed(log, entry));
      assert.equal(pick(log, ...query), expected);
    }
  });
}

test('pick skips a cut-off line and a JSON line that is no entry, with one warning each naming its line', () => {
  const log = newLog();
  seed(log, at('opus/high', 'pass'));
  fs.appendFileSync(log, '{"date":"2026-11\nnull\n42\n');
  seed(log, at('opus/high', 'pass'));
  const result = run(log, 'pick', FIND, 'backend', '2');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'opus medium');
  assert.deepEqual(result.stderr.trim().split('\n').map((warning) => warning.match(/line (\d+)/)[1]), ['2', '3', '4']);
});
test('the turn limit that decides split is the maxTurns of the agent of the kind', () => {
  const log = newLog();
  seed(log, at('sonnet/high', 'brief-fail', { count: 3, turns: 55 }));
  const result = runWithAgents({ researcher: (text) => text.replace(/^maxTurns: \d+$/m, 'maxTurns: 100') }, log, 'pick', FIND, 'backend', '2', ...PLAIN);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'haiku medium');
});

test('split uses researcher and checker maxTurns (24/30 and 32/40) and isolates turn samples per band', () => {
  const researcherLog = newLog();
  seed(researcherLog, at('haiku/medium', 'pass', { count: 3, kind: FIND, band: 1, turns: 24 }));
  assert.equal(pick(researcherLog, FIND, 'backend', 1), 'haiku low split');

  const checkerLog = newLog();
  seed(checkerLog, at('opus/medium', 'pass', { count: 3, kind: CHECK, band: 2, turns: 32 }));
  assert.equal(pick(checkerLog, CHECK, 'backend', 2), 'opus medium split');

  const bandLog = newLog();
  seed(bandLog, at('sonnet/high', 'brief-fail', { count: 3, band: 3, turns: 55 }));
  seed(bandLog, at('sonnet/high', 'brief-fail', { count: 3, band: 1, turns: 10 }));
  assert.equal(pick(bandLog, FIND, 'backend', 1), 'haiku medium');
  assert.equal(pick(bandLog, FIND, 'backend', 3), 'haiku medium split');

  const fallbackLog = newLog();
  seed(fallbackLog, at('sonnet/high', 'brief-fail', { count: 3, band: 3, turns: 55 }));
  assert.equal(pick(fallbackLog, FIND, 'backend', 1), 'haiku medium');
});

test('pick --why keeps line 1 as the pick and explains the level, the counted pairs and the turns', () => {
  const log = newLog();
  seed(log, at('opus/high', 'pass', { ...UP, turns: 10 }));
  seed(log, at('opus/high', 'model-fail'));
  const plain = run(log, 'pick', FIND, 'backend', '2');
  const why = run(log, 'pick', FIND, 'backend', '2', '--why');
  assert.equal(why.status, 0, why.stderr);
  const lines = why.stdout.trim().split('\n');
  assert.equal(lines[0], plain.stdout.trim());
  assert.match(why.stdout, /level: kind\+domain\+band/);
  assert.match(why.stdout, /opus\/high pass 2 model-fail 1/);
  assert.match(why.stdout, /mean turns of band 2: 10 of split limit 24/);
});

test('pick --why names the default and the coarser levels', () => {
  const log = newLog();
  assert.match(run(log, 'pick', FIND, 'backend', '2', '--why').stdout, /level: default[^\n]*\n[^]*mean turns of band 2: none/);
  seed(log, at('opus/high', 'pass', { ...UP, domain: 'docs', band: 1 }));
  assert.match(run(log, 'pick', FIND, 'backend', '2', '--why').stdout, /level: kind\n/);
  assert.match(run(log, 'pick', FIND, 'docs', '2', '--why').stdout, /level: kind\n/);
  assert.match(run(log, 'pick', FIND, 'backend', '1', '--why').stdout, /level: kind\+band\n/);
});
