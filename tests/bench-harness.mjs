import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

export const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/bench.mjs');

export const FIXTURES = path.join(REPOSITORY_ROOT, 'tests/fixtures/bench');

export const CASES = ['small-rename', 'small-rename-orchestrate', 'small-quote-style', 'small-quote-style-orchestrate'];

const FAKE_CLAUDE = `
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('9.9.9 (Claude Code)');
  process.exit(0);
}
const home = process.env.BOSSY_HOME;
const modeFile = home ? path.join(home, '.claude', 'bossy', 'mode') : null;
const evalDir = args[args.indexOf('--eval-dir') + 1];
const caseName = args.includes('--case') ? args[args.indexOf('--case') + 1] : null;
const isSlow = Boolean(process.env.FAKE_SLEEP_MS) && (!process.env.FAKE_SLEEP_CASE || caseName?.replace(/-orchestrate$/, '') === process.env.FAKE_SLEEP_CASE);
if (process.env.FAKE_MARKER && isSlow) spawn(process.execPath, ['-e', "setTimeout(() => require('fs').writeFileSync(process.env.FAKE_MARKER, 'x'), 3000)"], { stdio: 'ignore' });
const caseDir = caseName ? path.resolve(args[2], evalDir, caseName) : null;
const call = { args, pathFirst: process.env.PATH.split(path.delimiter)[0], pathDirs: process.env.PATH.split(path.delimiter), npmUpdateNotifier: process.env.NPM_CONFIG_UPDATE_NOTIFIER, effort: process.env.CLAUDE_CODE_EFFORT_LEVEL, routeMemory: process.env.BOSSY_ROUTE_MEMORY, cwd: process.cwd(), bossyHome: home, homeMode: modeFile && fs.existsSync(modeFile) ? fs.readFileSync(modeFile, 'utf8') : null, prompt: caseDir && fs.existsSync(path.join(caseDir, 'prompt.md')) ? fs.readFileSync(path.join(caseDir, 'prompt.md'), 'utf8') : null, hasRepos: caseDir ? fs.existsSync(path.join(caseDir, '..', 'repos', 'repo.tar.gz')) : null, reposLinked: caseDir && fs.existsSync(path.join(caseDir, '..', 'repos')) ? fs.lstatSync(path.join(caseDir, '..', 'repos')).isSymbolicLink() : null, started: Date.now() };
fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify(call));
if (isSlow) {
  process.on('SIGTERM', () => {});
  await new Promise((resolve) => setTimeout(resolve, Number(process.env.FAKE_SLEEP_MS)));
}
fs.appendFileSync(process.env.FAKE_LOG + 'l', JSON.stringify({ ...call, finished: Date.now() }) + '\\n');
const output = args[args.indexOf('--output-dir') + 1];
const arm = args.includes('--ablation') ? 'bossy' : evalDir;
const fakeCosts = JSON.parse(process.env.FAKE_COSTS ?? '{}');
const aggregate = process.env.FAKE_INTERLEAVED
  ? { cases: [{ name: caseName, arms: { with: [{ score: 1, passed: true, turns: 5, costUsd: fakeCosts[(arm === 'bossy' ? 'bossy ' : '') + args[args.indexOf('--model') + 1] + ' ' + process.env.CLAUDE_CODE_EFFORT_LEVEL] ?? fakeCosts[arm] ?? 0.5, durationSeconds: 30, tracePath: arm === 'bossy' ? 'e-/bossy.jsonl' : 'e-/bare.jsonl' }] } }] }
  : JSON.parse(fs.readFileSync(process.env.FAKE_AGGREGATE, 'utf8'));
const made = [];
for (const entry of aggregate.cases) {
  for (const runs of Object.values(entry.arms)) {
    for (const run of runs) {
      if (!run.tracePath) continue;
      const [prefix, trace] = run.tracePath.split('/');
      const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
      fs.mkdirSync(path.join(root, 'out'));
      fs.mkdirSync(path.join(root, 'home'), { mode: 0o000 });
      const source = path.join(process.env.FAKE_FIXTURES, trace);
      const text = fs.existsSync(source) ? fs.readFileSync(source, 'utf8').replaceAll('__REPO_ROOT__', process.cwd()) : null;
      if (text !== null) fs.writeFileSync(path.join(root, 'out', 'trace.jsonl'), text);
      const sessionId = text?.match(/"session_id":"([^"]+)"/)?.[1];
      if (home && sessionId && !process.env.FAKE_NO_MARKER) {
        fs.mkdirSync(path.join(home, '.claude', 'bossy', 'sessions'), { recursive: true });
        fs.writeFileSync(path.join(home, '.claude', 'bossy', 'sessions', sessionId), '');
      }
      if (process.env.FAKE_WORKSPACE) {
        const workspace = path.join(root, 'sealed', 'home', 'cwd');
        fs.mkdirSync(workspace, { recursive: true });
        const git = (...gitArgs) => execFileSync('git', ['-C', workspace, '-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', ...gitArgs]);
        git('init', '-q');
        fs.writeFileSync(path.join(workspace, 'cart.js'), 'export const total = 1;\\n');
        git('add', '-A');
        git('commit', '-qm', 'scaffold');
        fs.writeFileSync(path.join(workspace, 'cart.js'), 'export const total = 2;\\n');
        fs.writeFileSync(path.join(workspace, 'new.js'), 'export const added = true;\\n');
        fs.chmodSync(path.join(root, 'sealed'), 0o000);
      }
      run.tracePath = path.join(root, 'out', 'trace.jsonl');
      made.push(root);
    }
  }
}
fs.mkdirSync(output, { recursive: true });
if (process.env.FAKE_NO_AGGREGATE !== caseName) fs.writeFileSync(path.join(output, 'aggregate-result.json'), JSON.stringify(aggregate));
fs.writeFileSync(process.env.FAKE_MADE, JSON.stringify(made));
process.exit(Number(process.env.FAKE_STATUS ?? 0));
`;

export function project() {
  const root = tempDir('bench-');
  writeFiles(root, Object.fromEntries(CASES.map((name) => [`evals-cost/${name}/case.yaml`, `schema_version: "1.1"\nname: ${name}\n`])));
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude'), `#!${process.execPath}\n${FAKE_CLAUDE}`, { mode: 0o755 });
  return { root, bin, log: path.join(root, 'claude-call.json'), made: path.join(root, 'made.json') };
}

export function bench({ root, bin, log, made }, args, aggregate = path.join(FIXTURES, 'aggregate-result.json'), status = 0, extraEnv = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAKE_LOG: log, FAKE_MADE: made, FAKE_FIXTURES: FIXTURES, FAKE_AGGREGATE: aggregate, FAKE_STATUS: String(status), ...extraEnv }
  });
}

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function variantRun(mutate, status = 0) {
  const setup = project();
  const aggregate = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'aggregate-result.json'), 'utf8'));
  mutate(aggregate);
  const variant = path.join(setup.root, 'variant.json');
  fs.writeFileSync(variant, JSON.stringify(aggregate));
  const result = bench(setup, ['--yes', '--case', 'small-rename*', '--runs', '1'], variant, status);
  const output = fs.readdirSync(path.join(setup.root, 'evals-cost/results'));
  const usagePath = path.join(setup.root, 'evals-cost/results', output[0], 'usage.json');
  const made = fs.existsSync(setup.made) ? JSON.parse(fs.readFileSync(setup.made, 'utf8')) : [];
  return { result, made, usage: fs.existsSync(usagePath) ? JSON.parse(fs.readFileSync(usagePath, 'utf8')) : null };
}

export function cleanMade(made) {
  for (const dir of made.filter((entry) => fs.existsSync(entry))) {
    fs.chmodSync(path.join(dir, 'home'), 0o700);
    fs.rmSync(dir, { recursive: true });
  }
}

export const META = { startModel: 'claude-opus-5-5', effort: 'high', runs: 3, date: '2026-12-06', claudeVersion: '9.9.9' };

export const run = (name, arm, { cost = 1, seconds = 100, total = 1000, senior = total, passed = true, reply = 0, lead, output = 0, turns = 5 } = {}) => ({
  case: name,
  arm,
  passed,
  score: passed ? 1 : 0,
  seconds,
  costUsd: cost,
  tokens: { input: 0, output, cacheRead: 0, cacheWrite: 0, total },
  seniorTokens: senior,
  leadModel: lead ?? (arm === 'bossy' ? 'claude-sonnet-5-5' : 'claude-opus-5-5'),
  maxReplyTokens: reply,
  turns
});

export const usage = (runs, meta = META) => JSON.stringify({ meta, runs });

export const pair = (base, bare, bossy) => [
  ...bare.map((options) => run(base, 'bare', options)),
  ...bossy.map((options) => run(`${base}-orchestrate`, 'bossy', options))
];

export function report(files, extra = []) {
  const root = tempDir('report-');
  const names = files.map((_, index) => `usage-${index}.json`);
  writeFiles(root, Object.fromEntries(files.map((text, index) => [names[index], text])));
  return spawnSync(process.execPath, [SCRIPT, 'report', ...names.map((name) => path.join(root, name)), ...extra], { encoding: 'utf8' });
}

export const times = (count, options) => Array.from({ length: count }, () => options);

export const DELEGATE = ['fastapi-a', 'fastapi-b', 'fastapi-c'];

export const delegatePrompt = (tags) => `---\ndescription: "case"\nmax_turns: 30\ntags: [${tags}]\nallowed_tools: [Read, Glob, Grep, Edit, Write, Bash]\n---\n\nDo the task.\n`;

export function interleavedProject() {
  const setup = project();
  const files = { 'evals-cost/repos/repo.tar.gz': 'tar\n', 'evals-cost/small-rename/prompt.md': delegatePrompt('cost, bare') };
  for (const [index, name] of DELEGATE.entries()) {
    for (const folder of [name, `${name}-orchestrate`]) {
      files[`evals-cost/${folder}/case.yaml`] = `schema_version: "1.1"\nname: ${folder}\n`;
      files[`evals-cost/${folder}/scaffold.sh`] = 'echo x\n'.repeat(10 * (index + 1));
    }
    files[`evals-cost/${name}/prompt.md`] = delegatePrompt('cost, bare, delegate');
    files[`evals-cost/${name}-orchestrate/prompt.md`] = '---\ndescription: "case"\ntags: [cost, delegate]\n---\n\n/bossy:orchestrate Do the task.\n';
  }
  files['evals-cost/small-rename-orchestrate/scaffold.sh'] = 'echo x\n'.repeat(20);
  files['evals-cost/data/20260101T000000Z-opus.json'] = JSON.stringify({ meta: { startModel: 'claude-opus-5-5' }, runs: [{ case: 'fastapi-a', arm: 'bare', costUsd: 0.2 }, { case: 'fastapi-a-orchestrate', arm: 'bossy', costUsd: 0.4 }] });
  files['evals-cost/data/20260102T000000Z-opus.json'] = JSON.stringify({ meta: { startModel: 'claude-opus-5-5' }, runs: [{ case: 'small-rename-orchestrate', arm: 'bossy', costUsd: 0.5 }, { case: 'small-rename', arm: 'bare', costUsd: 0.1 }] });
  writeFiles(setup.root, files);
  return setup;
}

export const calls = (setup) => fs.readFileSync(`${setup.log}l`, 'utf8').trim().split('\n').map((line) => JSON.parse(line));

export const armOf = (call) => (call.args.includes('--ablation') ? 'bossy' : call.args[call.args.indexOf('--eval-dir') + 1]);

export const interleavedUsage = (setup) => {
  const made = calls(setup);
  const output = path.dirname(made[0].args[made[0].args.indexOf('--output-dir') + 1]);
  return JSON.parse(fs.readFileSync(path.join(output, 'usage.json'), 'utf8'));
};
