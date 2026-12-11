import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { signTest } from './lib/stats.mjs';

const SUFFIX = '-orchestrate';
const SKIPPED = [{ prefix: 'heldout-', bare: 'heldout-bare' }, { prefix: 'probe-', bare: 'probe-bare' }];
const isSkipped = (name) => SKIPPED.some(({ prefix }) => name.startsWith(prefix));
const HELDOUT_DIR = 'evals-cost';
const HIDDEN_TESTS = fileURLToPath(new URL('./hidden-tests.mjs', import.meta.url));
const HIDDEN_COUNT = /^hidden (\d+)\/(\d+)$/m;
const AGENT_TOOLS = new Set(['Agent', 'Task']);
const MIN_COST_SAVED = 20;
const MAX_REPLY_TOKENS = 2000;
const PLAIN_ARMS = new Set(['bare', 'passive', 'bare-passive']);
const RUN_KEYS = { bossy: 'with', passive: 'with', bare: 'without' };
const columnsOf = (treated) => ['Case', 'Tokens saved', 'Senior tokens saved', 'Time saved', 'Cost saved', 'Passes bare', `Passes ${treated}`, 'Largest worker reply'];
const RATIO_COLUMNS = ['Case', 'Cost', 'Total tokens', 'Output tokens', 'Turns', 'Time'];
const ratioTitle = (treated) => `Median of runs per case, bare / ${treated} = ${treated}-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)`;
const BOOTSTRAPS = 10000;
const REPORT_USAGE = 'usage: node scripts/bench.mjs report <usage.json>... [--markdown <file>]';
const COMPARE_USAGE = 'usage: node scripts/bench.mjs compare --base <usage.json>... --candidate <usage.json>... [--arm bossy|passive|bare] [--cleared <case>...] [--markdown <file>]';
const USAGE = 'usage: node scripts/bench.mjs [run|report|compare] [--model <id>] [--effort <level>] [--runs <n>] [--jobs <n>] [--arm both|bossy|bare|passive|bare-passive] [--case <glob>] [--eval-dir <dir>] [--max-cost-usd <usd>] [--skill-effort] [--keep-traces] [--dry-run] [--yes]';
const DEFAULTS = { model: 'claude-opus-5-5', effort: 'high', runs: '3', jobs: '1', arm: 'both', case: null, 'eval-dir': 'evals-cost', 'max-cost-usd': '25' };

function fail(message) {
  console.error(message);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { ...DEFAULTS, dryRun: false, yes: false, skillEffort: false, keepTraces: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const name = flag.startsWith('--') ? flag.slice(2) : null;
    if (name === 'dry-run') options.dryRun = true;
    else if (name === 'yes') options.yes = true;
    else if (name === 'skill-effort') options.skillEffort = true;
    else if (name === 'keep-traces') options.keepTraces = true;
    else if (name !== null && Object.hasOwn(DEFAULTS, name)) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('-')) fail(`${flag} needs a value that does not start with a dash\n${USAGE}`);
      options[name] = value;
      index += 1;
    } else fail(`unknown option ${flag}\n${USAGE}`);
  }
  if (!/^[1-9]\d*$/.test(options.runs)) fail(`--runs must be a whole number above 0\n${USAGE}`);
  if (!/^[1-8]$/.test(options.jobs)) fail(`--jobs must be a whole number from 1 to 8\n${USAGE}`);
  if (!/^(both|bossy|bare|passive|bare-passive)$/.test(options.arm)) fail(`--arm must be both, bossy, bare, passive or bare-passive\n${USAGE}`);
  if (options.skillEffort && options.arm !== 'bossy') fail(`--skill-effort needs --arm bossy, because the bare arm has no skill to set effort\n${USAGE}`);
  if (options.skillEffort) options.effort = 'skill';
  const cap = Number(options['max-cost-usd']);
  if (!/^\d+(\.\d+)?$/.test(options['max-cost-usd']) || !(cap > 0)) fail(`--max-cost-usd must be a number above 0\n${USAGE}`);
  return options;
}

function globPattern(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

const caseGlob = (options) => (options.arm === 'bossy' ? (options.case === null ? `*${SUFFIX}` : options.case.endsWith(SUFFIX) ? options.case : `${options.case}${SUFFIX}`) : options.case);

function allCases(evalDir) {
  const root = path.resolve(evalDir);
  if (!fs.existsSync(root)) fail(`no eval dir ${evalDir}`);
  return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'case.yaml'))).sort();
}

const skipsHeldout = (options) => options.case === null && path.basename(path.resolve(options['eval-dir'])) === HELDOUT_DIR && allCases(options['eval-dir']).some(isSkipped);

function findCases(options) {
  const evalDir = options['eval-dir'];
  const glob = caseGlob(options);
  const pattern = glob === null ? null : globPattern(glob);
  const skip = skipsHeldout(options);
  const cases = allCases(evalDir).filter((name) => pattern === null || pattern.test(name)).filter((name) => !PLAIN_ARMS.has(options.arm) || !name.endsWith(SUFFIX)).filter((name) => !skip || !isSkipped(name));
  if (cases.length === 0) fail(`no case in ${evalDir} matches ${glob ?? '*'}`);
  return cases;
}

function promptTags(evalDir, name) {
  const file = path.join(path.resolve(evalDir), name, 'prompt.md');
  const line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(/^tags:\s*\[([^\]]*)\]/m) : null;
  return line === null ? [] : line[1].split(',').map((tag) => tag.trim()).filter(Boolean);
}

function tagArgs(options) {
  if (PLAIN_ARMS.has(options.arm)) return ['--tag', 'bare', ...(options.case === null ? [] : SKIPPED.map(({ bare }) => bare))];
  if (!skipsHeldout(options)) return [];
  const tuning = allCases(options['eval-dir']).filter((name) => !isSkipped(name));
  const held = new Set(allCases(options['eval-dir']).filter(isSkipped).flatMap((name) => promptTags(options['eval-dir'], name)));
  const tags = [...new Set(tuning.flatMap((name) => promptTags(options['eval-dir'], name)))].sort();
  const shared = tags.filter((tag) => held.has(tag));
  if (tags.length === 0 || shared.length > 0) fail(`held-out cases need tags no tuning case has; shared: ${shared.join(', ') || 'none, tuning cases have no tags'}`);
  return ['--tag', ...tags];
}

function evalArgs(options, outputDir) {
  return [
    'plugin', 'eval', '.', '--eval-dir', options['eval-dir'], '--scaffold', '--trust-plugin', '--no-publish', '--keep-temp',
    '--model', options.model, '--allow-tools', 'Bash', 'Edit', 'Write', 'Agent', 'Skill',
    '--output-dir', outputDir, '--runs', options.runs, '-j', options.jobs, '--max-cost-usd', options['max-cost-usd'],
    ...(RUN_KEYS[options.arm] === 'with' ? ['--ablation', 'none'] : []),
    ...tagArgs(options),
    ...(caseGlob(options) === null ? [] : ['--case', caseGlob(options)])
  ];
}

function printPlan(options, cases) {
  const runs = Number(options.runs);
  const arms = RUN_KEYS[options.arm] === 'with' ? 1 : 2;
  const total = cases.length * arms * runs;
  const scope = { both: 'both arms', bossy: 'the bossy arm only', bare: 'the bare arm only', passive: 'the passive arm only', 'bare-passive': 'the bare and passive arms' }[options.arm];
  console.log(`Start: ${options.model} ${options.effort} in ${scope}`);
  const pairs = [...new Set(cases.map((name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name)))];
  console.log(`Pairs in ${options['eval-dir']}: ${pairs.join(', ')} (${cases.length} case folders)`);
  console.log(`${cases.length} cases x ${arms} arm${arms === 1 ? '' : 's'} x ${runs} runs = ${total} agent runs, ${arms === 1 || options.arm === 'bare-passive' ? total : total / 2} used by the report`);
  console.log(`Jobs: ${options.jobs} at once`);
  console.log(`Cost cap: --max-cost-usd ${options['max-cost-usd']} (the eval stops there and reports partial results)`);
  console.log(`Command: ${options.skillEffort ? '' : `CLAUDE_CODE_EFFORT_LEVEL=${options.effort} `}claude ${evalArgs(options, `${options['eval-dir']}/results/<UTC time>-${options.model}-${options.effort}`).join(' ')}`);
  console.log('Add --yes to run it: it costs model usage on your account.');
}

function readTrace(tracePath) {
  const events = fs.readFileSync(tracePath, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
  const init = events.find((event) => event.type === 'system' && event.subtype === 'init');
  const result = events.findLast((event) => event.type === 'result');
  if (!result) throw new Error(`${tracePath} has no result line`);
  return { events, leadModel: init?.model ?? null, models: result.modelUsage ?? {} };
}

function tokenCounts(models) {
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  let senior = 0;
  for (const [id, entry] of Object.entries(models)) {
    const counts = { input: entry.inputTokens ?? 0, output: entry.outputTokens ?? 0, cacheRead: entry.cacheReadInputTokens ?? 0, cacheWrite: entry.cacheCreationInputTokens ?? 0 };
    const all = counts.input + counts.output + counts.cacheRead + counts.cacheWrite;
    for (const key of Object.keys(counts)) tokens[key] += counts[key];
    tokens.total += all;
    if (id.includes('opus')) senior += all;
  }
  return { tokens, senior };
}

const textLength = (content) => (typeof content === 'string' ? content.length : (content ?? []).reduce((total, part) => total + (part.text?.length ?? 0), 0));

function maxReplyTokens(events) {
  const agentCalls = new Set();
  let longest = 0;
  for (const event of events) {
    for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (part.type === 'tool_use' && AGENT_TOOLS.has(part.name)) agentCalls.add(part.id);
      if (part.type === 'tool_result' && agentCalls.has(part.tool_use_id)) longest = Math.max(longest, textLength(part.content));
    }
    if (event.type === 'system' && event.subtype === 'task_notification' && agentCalls.has(event.tool_use_id)) longest = Math.max(longest, textLength(event.summary));
  }
  return Math.ceil(longest / 4);
}

function storedArms(option, name) {
  if (option === 'bare-passive') return ['bare', 'passive'];
  if (option === 'passive') return ['passive'];
  return [name.endsWith(SUFFIX) ? 'bossy' : 'bare'];
}

function usageOf(name, arm, run) {
  const base = { case: name, arm, passed: run.passed, hidden: null, score: run.score, seconds: run.durationSeconds, costUsd: run.costUsd };
  let trace;
  try {
    trace = readTrace(run.tracePath);
  } catch {
    return { ...base, tokens: null, seniorTokens: null, leadModel: null, maxReplyTokens: null, turns: run.turns, note: 'no trace' };
  }
  const { tokens, senior } = tokenCounts(trace.models);
  return { ...base, tokens, seniorTokens: senior, leadModel: trace.leadModel, maxReplyTokens: maxReplyTokens(trace.events), turns: run.turns };
}

function tmpRoots() {
  return new Set([os.tmpdir(), '/tmp'].filter((dir) => fs.existsSync(dir)).map((dir) => fs.realpathSync(dir)));
}

function openAll(dir) {
  fs.chmodSync(dir, 0o700);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) openAll(path.join(dir, entry.name));
  }
}

function removeKeptDirs(tracePaths) {
  const roots = tmpRoots();
  for (const tracePath of tracePaths) {
    const dir = path.dirname(path.dirname(tracePath));
    if (!path.basename(dir).startsWith('e-') || !fs.existsSync(dir)) continue;
    const real = fs.realpathSync(dir);
    if (!fs.lstatSync(real).isDirectory() || !roots.has(path.dirname(real))) continue;
    openAll(real);
    fs.rmSync(real, { recursive: true, force: true });
  }
}

function openWorkspace(tracePath) {
  const sealed = path.join(path.dirname(path.dirname(tracePath)), 'sealed');
  if (!fs.existsSync(sealed)) return null;
  openAll(sealed);
  return path.join(sealed, 'home', 'cwd');
}

function withHiddenResult(usage, caseDir, tracePath) {
  if (!fs.existsSync(path.join(caseDir, 'hidden'))) return usage;
  const workspace = tracePath ? openWorkspace(tracePath) : null;
  if (workspace === null || !fs.existsSync(workspace)) return { ...usage, passed: false, note: usage.note ?? 'hidden tests not run: no workspace' };
  const ran = spawnSync(process.execPath, [HIDDEN_TESTS, 'run', caseDir, workspace], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const count = HIDDEN_COUNT.exec(ran.stdout ?? '');
  if (!count) return { ...usage, passed: false, note: usage.note ?? `hidden tests not run: no test count (exit ${ran.status ?? ran.signal})` };
  return { ...usage, passed: usage.passed === true && count[1] === count[2], hidden: `${count[1]}/${count[2]}` };
}

function workspaceDiff(tracePath) {
  const workspace = openWorkspace(tracePath);
  if (workspace === null) return null;
  const git = (...args) => spawnSync('git', ['-C', workspace, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const scaffold = git('rev-list', '--max-parents=0', 'HEAD');
  if (scaffold.status !== 0) return null;
  git('add', '-A');
  return git('diff', '--cached', scaffold.stdout.trim().split('\n')[0]).stdout;
}

function copyTraces(usedTraces, tracesDir, onlyFailed) {
  if (onlyFailed && usedTraces.every((used) => used.passed)) return;
  fs.mkdirSync(tracesDir, { recursive: true });
  const counts = {};
  for (const { name, tracePath, passed } of usedTraces) {
    counts[name] = (counts[name] ?? 0) + 1;
    if (onlyFailed && passed) continue;
    const stem = path.join(tracesDir, `${name}-${counts[name]}`);
    if (fs.existsSync(tracePath)) fs.copyFileSync(tracePath, `${stem}.jsonl`);
    const diff = workspaceDiff(tracePath);
    if (diff !== null) fs.writeFileSync(`${stem}.diff`, diff);
  }
  console.log(`kept ${onlyFailed ? 'failed-run ' : ''}traces and workspace diffs in ${tracesDir}`);
}

function hashedFiles(dir, relative = '') {
  const own = (entry) => path.join(relative, entry.name);
  return fs.readdirSync(path.join(dir, relative), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => (entry.isDirectory() ? hashedFiles(dir, own(entry)) : [own(entry)]));
}

function caseHash(evalDir, name) {
  const root = path.resolve(evalDir, name);
  const hash = createHash('sha256');
  const inputs = [...['prompt.md', 'scaffold.sh'].filter((file) => fs.existsSync(path.join(root, file))), ...['graders', 'hidden'].filter((dir) => fs.existsSync(path.join(root, dir))).flatMap((dir) => hashedFiles(root, dir))];
  for (const file of inputs) hash.update(`${file}\0${fs.readFileSync(path.join(root, file))}\0`);
  return hash.digest('hex').slice(0, 16);
}

function claudeVersion() {
  const result = spawnSync('claude', ['--version'], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim().split(/\s+/)[0] : 'unknown';
}

function runBench(options) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const outputDir = path.resolve(options['eval-dir'], 'results', `${stamp}-${options.model}-${options.effort}`);
  const env = { ...process.env, CLAUDE_CODE_EFFORT_LEVEL: options.effort, BOSSY_ROUTE_MEMORY: path.join(outputDir, 'route-memory.jsonl') };
  if (options.skillEffort) delete env.CLAUDE_CODE_EFFORT_LEVEL;
  const cases = findCases(options);
  const caseHashes = Object.fromEntries(cases.map((name) => [name, caseHash(options['eval-dir'], name)]));
  const evalRun = spawnSync('claude', evalArgs(options, outputDir), { stdio: 'inherit', env });
  if (evalRun.error) fail(`cannot start claude: ${evalRun.error.message}`);
  const aggregatePath = path.join(outputDir, 'aggregate-result.json');
  if (!fs.existsSync(aggregatePath)) fail(`the eval exited ${evalRun.status} and wrote no ${aggregatePath}`);
  const aggregate = JSON.parse(fs.readFileSync(aggregatePath, 'utf8'));
  const runs = [];
  const usedTraces = [];
  const badTraces = new Set();
  for (const entry of aggregate.cases ?? []) {
    for (const arm of storedArms(options.arm, entry.name)) for (const run of entry.arms?.[RUN_KEYS[arm]] ?? []) {
      const usage = withHiddenResult(usageOf(entry.name, arm, run), path.resolve(options['eval-dir'], entry.name), run.tracePath);
      runs.push(usage);
      if (run.tracePath) usedTraces.push({ name: entry.name, tracePath: run.tracePath, passed: usage.passed === true });
      if (run.tracePath && usage.note === 'no trace') badTraces.add(run.tracePath);
    }
  }
  const meta = { startModel: options.model, effort: options.effort, runs: Number(options.runs), jobs: Number(options.jobs), date: new Date().toISOString().slice(0, 10), claudeVersion: claudeVersion(), cases, caseHashes, evalStatus: evalRun.status };
  const usagePath = path.join(outputDir, 'usage.json');
  fs.writeFileSync(usagePath, `${JSON.stringify({ meta, runs }, null, 2)}\n`);
  console.log(`wrote ${usagePath}`);
  copyTraces(usedTraces, path.join(outputDir, 'traces'), !options.keepTraces);
  const allTraces = (aggregate.cases ?? []).flatMap((entry) => Object.values(entry.arms ?? {}).flat().map((run) => run.tracePath).filter(Boolean));
  removeKeptDirs(allTraces.filter((tracePath) => !badTraces.has(tracePath)));
  printReport([usagePath]);
}

const present = (value) => typeof value === 'number' && Number.isFinite(value);
const sum = (values) => (values.every(present) ? values.reduce((total, value) => total + value, 0) : null);
const mean = (values) => (values.length === 0 || sum(values) === null ? null : sum(values) / values.length);
const unique = (values) => [...new Set(values)].join(', ');
const savedPercent = (bare, bossy) => {
  if (!present(bare) || !present(bossy)) return undefined;
  return bare === 0 ? null : Math.round((1 - bossy / bare) * 100);
};
const costPerPassingRun = (runs) => {
  const passing = runs.filter((run) => run.passed).length;
  const total = sum(runs.map((run) => run.costUsd));
  return passing === 0 || total === null ? null : total / passing;
};
const saved = (percent) => {
  if (percent === undefined) return 'no data';
  if (percent === null) return 'n/a';
  return percent < 0 ? `${-percent}% more` : `${percent}% saved`;
};

function parseReportArgs(argv) {
  const files = [];
  let markdown = null;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--markdown') {
      markdown = argv[index + 1];
      index += 1;
      if (!markdown) fail(REPORT_USAGE);
    } else {
      files.push(argv[index]);
    }
  }
  if (files.length === 0) fail(REPORT_USAGE);
  return { files, markdown };
}

function readUsage(files) {
  const runs = [];
  const metas = [];
  for (const file of files) {
    let usage;
    try {
      usage = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      fail(`cannot read ${file}: ${error.message}`);
    }
    if (!Array.isArray(usage.runs) || (usage.runs.length === 0 && !usage.meta?.cases?.length)) fail(`${file} has no runs`);
    runs.push(...usage.runs);
    metas.push({ ...usage.meta, arms: new Set(usage.runs.map((run) => run.arm)), covered: [...new Set([...(Array.isArray(usage.meta?.cases) ? usage.meta.cases : []), ...usage.runs.map((run) => run.case)])] });
  }
  return { runs, metas };
}

function checkCaseHashes(metas) {
  const seen = new Map();
  const unknown = new Set();
  for (const meta of metas) {
    const hashes = meta.caseHashes !== null && typeof meta.caseHashes === 'object' ? meta.caseHashes : {};
    for (const name of meta.covered) {
      if (typeof hashes[name] !== 'string') unknown.add(name);
      else seen.set(name, new Set([...(seen.get(name) ?? []), hashes[name]]));
    }
  }
  const differing = [...seen].filter(([, hashes]) => hashes.size > 1).map(([name]) => name).sort();
  if (differing.length > 0) fail(`case hashes differ between usage files, so the runs are not the same cases and are not pooled: ${differing.join(', ')}`);
  return [...unknown].sort();
}

function sides(runs, listed, treated) {
  const baseOf = (name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name);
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

function passCounts(bare, bossy) {
  return {
    bare: bare.filter((run) => run.passed).length,
    bareRuns: bare.length,
    bossy: bossy.filter((run) => run.passed).length,
    bossyRuns: bossy.length
  };
}

function plainTable(rows, columns) {
  const widths = columns.map((column, index) => Math.max(column.length, ...rows.map((cells) => cells[index].length)));
  return [columns, ...rows].map((cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd()).join('\n');
}

function markdownTable(rows, columns) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n');
}

const RATIO_METRICS = [
  (run) => run.costUsd,
  (run) => run.tokens?.total,
  (run) => run.tokens?.output,
  (run) => run.turns,
  (run) => run.seconds
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const geometricMean = (ratios) => Math.exp(ratios.reduce((total, ratio) => total + Math.log(ratio), 0) / ratios.length);

function bootstrapInterval(ratios) {
  const random = seededRandom(1);
  const means = [];
  for (let round = 0; round < BOOTSTRAPS; round += 1) {
    means.push(geometricMean(ratios.map(() => ratios[Math.floor(random() * ratios.length)])));
  }
  means.sort((a, b) => a - b);
  return [means[Math.floor(0.025 * (BOOTSTRAPS - 1))], means[Math.ceil(0.975 * (BOOTSTRAPS - 1))]];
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
    if (ratios.length === 0) summary.push('no data');
    else {
      const [low, high] = bootstrapInterval(ratios);
      summary.push(`${geometricMean(ratios).toFixed(2)}x [${low.toFixed(2)}, ${high.toFixed(2)}] n=${ratios.length}`);
    }
  }
  return [...complete.map((entry, index) => [entry.base, ...cells[index]]), ['geometric mean', ...summary]];
}

function printReport(argv) {
  const { files, markdown } = parseReportArgs(argv);
  const { runs: allRuns, metas } = readUsage(files);
  const treated = metas.map((meta) => [...meta.arms].find((arm) => arm !== 'bare')).filter(Boolean).at(-1) ?? 'bossy';
  const runs = allRuns.filter((run) => run.arm === 'bare' || run.arm === treated);
  const unknownCases = checkCaseHashes(metas);
  const unknownLine = unknownCases.length === 0 ? null : `Case versions unknown (no hash in the usage file): ${unknownCases.join(', ')}`;
  const columns = columnsOf(treated);
  const pairs = sides(runs, metas.flatMap((meta) => (Array.isArray(meta.cases) ? meta.cases : [])), treated);
  const capStopped = metas.some((meta) => meta.evalStatus === 2);
  const stopped = capStopped ? ': cost cap stopped the run' : '';
  const failures = [];
  const rows = [];
  const complete = [];
  const armsPresent = [...new Set(runs.map((run) => run.arm))];
  const onlyArm = armsPresent.length === 1 ? armsPresent[0] : null;
  const covered = [];

  for (const { base, bare, bossy } of pairs) {
    if (onlyArm) {
      const own = onlyArm === 'bare' ? bare : bossy;
      if (own.length > 0) covered.push(own);
      const passed = `${own.filter((run) => run.passed).length} of ${own.length}`;
      rows.push([base, 'no runs', 'no runs', 'no runs', 'no runs', onlyArm === 'bare' ? passed : 'no runs', onlyArm === 'bare' ? 'no runs' : passed, 'no runs']);
      continue;
    }
    if (bare.length === 0) failures.push(`${base}: no bare runs (case ${base})${stopped}`);
    if (bossy.length === 0) failures.push(`${base}: no ${treated} runs (case ${treated === 'passive' ? base : base + SUFFIX})${stopped}`);
    if (bare.length === 0 || bossy.length === 0) {
      rows.push([base, ...columns.slice(1).map(() => 'no runs')]);
      continue;
    }
    const passes = passCounts(bare, bossy);
    const reply = Math.max(0, ...bossy.map((run) => run.maxReplyTokens));
    rows.push(row(base, means(bare), means(bossy), passes, reply));
    complete.push({ base, bare, bossy, passes, reply });
    if (passes.bossy * passes.bareRuns < passes.bare * passes.bossyRuns) {
      failures.push(`${base}: ${treated} passes ${passes.bossy} of ${passes.bossyRuns} against ${passes.bare} of ${passes.bareRuns} bare`);
    }
  }

  if (onlyArm) {
    const missing = onlyArm === 'bare' ? treated : 'bare';
    failures.push(`no ${missing} runs in these files: pair them with a ${missing} usage.json`);
  }

  if (complete.length > 0) {
    const pooled = (key, side) => sum(complete.map((entry) => means(entry[side])[key]));
    const pooledMeans = (side) => ({ tokens: pooled('tokens', side), senior: pooled('senior', side), seconds: pooled('seconds', side), cost: pooled('cost', side) });
    const bare = pooledMeans('bare');
    const bossy = pooledMeans('bossy');
    const passes = {
      bare: sum(complete.map((entry) => entry.passes.bare)),
      bareRuns: sum(complete.map((entry) => entry.passes.bareRuns)),
      bossy: sum(complete.map((entry) => entry.passes.bossy)),
      bossyRuns: sum(complete.map((entry) => entry.passes.bossyRuns))
    };
    const reply = Math.max(...complete.map((entry) => entry.reply));
    rows.push(row('pooled', bare, bossy, passes, reply));
    const costSaved = savedPercent(bare.cost, bossy.cost);
    if (costSaved === undefined) failures.push('pooled cost saved: no data');
    else if (treated === 'bossy' && (costSaved === null || costSaved < MIN_COST_SAVED)) failures.push(`pooled cost saved is ${costSaved ?? 'n/a'}%, below ${MIN_COST_SAVED}%`);
    for (const [key, label] of [['tokens', 'tokens'], ['senior', 'senior tokens'], ['seconds', 'time']]) {
      if (savedPercent(bare[key], bossy[key]) === undefined) failures.push(`pooled ${label} saved: no data`);
    }
    if (treated === 'bossy' && reply > MAX_REPLY_TOKENS) failures.push(`largest worker reply is ${reply} tokens, above ${MAX_REPLY_TOKENS}`);
  }

  const startOf = (arm) => {
    const own = metas.filter((meta) => meta.arms.has(arm));
    return own.length === 0 ? null : `${unique(own.map((meta) => meta.startModel))} ${unique(own.map((meta) => meta.effort))}`;
  };
  const [bareStart, bossyStart] = [startOf('bare'), startOf(treated)];
  const start = onlyArm
    ? `${startOf(onlyArm)} in the ${onlyArm} arm only.`
    : bareStart !== null && bossyStart !== null && bareStart !== bossyStart
    ? `bare ${bareStart}, ${treated} ${bossyStart}.`
    : `${unique(metas.map((meta) => meta.startModel))} ${unique(metas.map((meta) => meta.effort))} in both arms.`;
  let perPassingRun = null;
  if (complete.length > 0) {
    const percent = savedPercent(costPerPassingRun(complete.flatMap((entry) => entry.bare)), costPerPassingRun(complete.flatMap((entry) => entry.bossy)));
    perPassingRun = typeof percent === 'number' ? `Cost per passing run: ${treated} ${Math.abs(percent)}% ${percent < 0 ? 'more' : 'less'} than bare` : 'Cost per passing run: no data';
  }
  const sideLengths = onlyArm ? covered.map((own) => own.length) : complete.flatMap((entry) => [entry.bare.length, entry.bossy.length]);
  const runsPerArm = [...new Set(sideLengths)].sort((a, b) => a - b).join(', ');
  const [bareRuns, bossyRuns] = ['bare', 'bossy'].map((arm) => [...new Set(complete.map((entry) => entry[arm].length))]);
  const runsText = bareRuns.length === 1 && bossyRuns.length === 1 && bareRuns[0] !== bossyRuns[0] ? `bare ${bareRuns[0]}, ${treated} ${bossyRuns[0]} runs per case` : `${runsPerArm} runs per arm`;
  const leads = onlyArm ? covered.flat() : complete.flatMap((entry) => entry.bossy);
  const header = [
    `Start: ${start}`,
    ...(onlyArm === 'bare' || treated === 'passive' ? [] : [`bossy lead: ${unique(leads.map((run) => run.leadModel))}.`]),
    `${onlyArm ? covered.length : complete.length} cases, ${runsText}, ${unique(metas.map((meta) => meta.date))}, claude ${unique(metas.map((meta) => meta.claudeVersion))}`
  ].join(' ');
  const verdict = failures.length === 0 ? ['MET'] : ['NOT MET', ...failures];

  console.log(header);
  const ratios = complete.length > 0 ? ratioRows(complete) : null;
  console.log(plainTable(rows, columns));
  if (perPassingRun) console.log(`\n${perPassingRun}`);
  if (unknownLine) console.log(`\n${unknownLine}`);
  if (ratios) console.log(`\n${ratioTitle(treated)}\n${plainTable(ratios, RATIO_COLUMNS)}\n`);
  for (const line of verdict) console.log(line);

  if (markdown) {
    fs.writeFileSync(markdown, `${header}\n\n${markdownTable(rows, columns)}\n\n${perPassingRun ? `${perPassingRun}\n\n` : ''}${unknownLine ? `${unknownLine}\n\n` : ''}${ratios ? `${ratioTitle(treated)}\n\n${markdownTable(ratios, RATIO_COLUMNS)}\n\n` : ''}${[verdict[0], ...failures.map((line) => `- ${line}`)].join('\n\n')}\n`);
    console.log(`wrote ${markdown}`);
  }

  if (failures.length > 0) process.exitCode = 1;
}

function parseCompareArgs(argv) {
  const lists = { '--base': [], '--candidate': [], '--cleared': [] };
  const single = { '--arm': 'bossy', '--markdown': null };
  let current = null;
  for (const argument of argv) {
    if (Object.hasOwn(lists, argument) || Object.hasOwn(single, argument)) {
      current = argument;
      if (Object.hasOwn(single, argument)) single[argument] = undefined;
    } else if (argument.startsWith('--')) fail(`unknown option ${argument}\n${COMPARE_USAGE}`);
    else if (current === null) fail(COMPARE_USAGE);
    else if (Object.hasOwn(lists, current)) lists[current].push(argument);
    else if (single[current] === undefined) single[current] = argument;
    else fail(`${current} takes one value\n${COMPARE_USAGE}`);
  }
  if (Object.values(single).includes(undefined)) fail(COMPARE_USAGE);
  if (lists['--base'].length === 0 || lists['--candidate'].length === 0) fail(COMPARE_USAGE);
  if (!['bossy', 'passive', 'bare'].includes(single['--arm'])) fail(`--arm must be bossy, passive or bare\n${COMPARE_USAGE}`);
  return { base: lists['--base'], candidate: lists['--candidate'], cleared: lists['--cleared'], arm: single['--arm'], markdown: single['--markdown'] };
}

const money = (value) => (present(value) ? value.toFixed(4) : 'no data');
const intervalText = (ratios) => {
  if (ratios.length === 0) return 'no data';
  const [low, high] = bootstrapInterval(ratios);
  return `${geometricMean(ratios).toFixed(2)}x [${low.toFixed(2)}, ${high.toFixed(2)}] n=${ratios.length}`;
};
const perPassing = (runs) => {
  const passing = runs.filter((entry) => entry.passed).length;
  const total = sum(runs.map((entry) => entry.costUsd));
  return passing === 0 || total === null ? null : total / passing;
};
const MIN_DECISIVE = 6;

function printCompare(argv) {
  const { base, candidate, cleared, arm, markdown } = parseCompareArgs(argv);
  const read = (files) => {
    const { runs, metas } = readUsage(files);
    return { runs: runs.filter((entry) => entry.arm === arm), metas };
  };
  const [baseSide, candidateSide] = [read(base), read(candidate)];
  const unknownCases = checkCaseHashes([...baseSide.metas, ...candidateSide.metas]);
  const caseNames = (own) => [...new Set(own.runs.map((entry) => entry.case))];
  const [baseCases, candidateCases] = [caseNames(baseSide), caseNames(candidateSide)];
  if (baseSide.runs.length === 0 || candidateSide.runs.length === 0) fail(`no ${arm} runs on the ${baseSide.runs.length === 0 ? 'base' : 'candidate'} side`);
  const lacking = [...baseCases.filter((name) => !candidateCases.includes(name)).map((name) => `${name} (not in the candidate)`), ...candidateCases.filter((name) => !baseCases.includes(name)).map((name) => `${name} (not in the base)`)];
  if (lacking.length > 0) fail(`the sides do not hold the same cases: ${lacking.join(', ')}`);
  const names = [...baseCases].sort();
  const notCases = cleared.filter((name) => !names.includes(name));
  if (notCases.length > 0) fail(`--cleared names no case: ${notCases.join(', ')}`);

  const cases = names.map((name) => {
    const [own, other] = [baseSide.runs.filter((entry) => entry.case === name), candidateSide.runs.filter((entry) => entry.case === name)];
    const [basePasses, candidatePasses] = [own.filter((entry) => entry.passed).length, other.filter((entry) => entry.passed).length];
    return { name, base: own, candidate: other, basePasses, candidatePasses, smaller: candidatePasses * own.length < basePasses * other.length, cleared: cleared.includes(name) };
  });
  const ratioOf = (read) => {
    const ratios = [];
    const left = [];
    for (const entry of cases) {
      const [one, two] = [read(entry.base), read(entry.candidate)];
      if (present(one) && present(two) && one > 0 && two > 0) ratios.push(two / one);
      else left.push(entry.name);
    }
    return { ratios, left };
  };
  const perRun = (own) => mean(own.map((entry) => entry.costUsd));
  const passing = ratioOf(perPassing);
  const running = ratioOf(perRun);

  const decisive = cases.filter((entry) => {
    const [one, two] = [perPassing(entry.base), perPassing(entry.candidate)];
    return entry.basePasses > 0 && entry.candidatePasses > 0 && present(one) && present(two) && one !== two;
  });
  const candidateWins = decisive.filter((entry) => perPassing(entry.candidate) < perPassing(entry.base)).length;
  const baseWins = decisive.length - candidateWins;
  const p = signTest(candidateWins, baseWins);
  const signCounts = decisive.length >= MIN_DECISIVE && p < 0.05;
  const [low, high] = passing.ratios.length === 0 ? [null, null] : bootstrapInterval(passing.ratios);

  const worseCases = cases.filter((entry) => entry.smaller && !entry.cleared).map((entry) => entry.name);
  const reasons = [];
  if (worseCases.length > 0) reasons.push(`worse cases: ${worseCases.join(', ')}`);
  if (low !== null && low > 1) reasons.push('the interval lies wholly above 1');
  if (signCounts && baseWins > candidateWins) reasons.push('the sign test favours the base');
  const verdict = reasons.length > 0
    ? `VERDICT: WORSE (${reasons.join('; ')})`
    : (high !== null && high < 1) || (signCounts && candidateWins > baseWins)
    ? 'VERDICT: BEATS'
    : 'VERDICT: NOT WORSE';

  const versions = (own) => unique(own.metas.map((meta) => `claude ${meta.claudeVersion}, ${meta.date}`));
  const header = `Compare ${arm} arm, base: ${base.length} file(s), ${versions(baseSide)}; candidate: ${candidate.length} file(s), ${versions(candidateSide)}`;
  const caseColumns = ['Case', 'Base passes', 'Candidate passes', 'Base cost per run', 'Candidate cost per run', ''];
  const caseRows = cases.map((entry) => [entry.name, `${entry.basePasses} of ${entry.base.length}`, `${entry.candidatePasses} of ${entry.candidate.length}`, money(perRun(entry.base)), money(perRun(entry.candidate)), entry.cleared ? 'cleared' : entry.smaller ? 'worse' : '']);
  const sideColumns = ['Side', 'Runs', 'Passes', 'Cost per run', 'Cost per passing run'];
  const sideRow = (label, own) => [label, String(own.length), String(own.filter((entry) => entry.passed).length), money(perRun(own)), money(perPassing(own))];
  const sideRows = [sideRow('base', baseSide.runs), sideRow('candidate', candidateSide.runs)];
  const lines = [
    `Cost per passing run, candidate / base: ${intervalText(passing.ratios)} (95% bootstrap over cases, seed 1, ${BOOTSTRAPS} resamples)`,
    ...(passing.left.length > 0 ? [`Left out of the cost per passing run ratio (no pass on a side): ${passing.left.join(', ')}`] : []),
    `Cost per run, candidate / base: ${intervalText(running.ratios)}`,
    ...(running.left.length > 0 ? [`Left out of the cost per run ratio (no cost data): ${running.left.join(', ')}`] : []),
    `Sign test on cost per passing run: candidate wins ${candidateWins}, base wins ${baseWins}, ${decisive.length} decisive cases${decisive.length < MIN_DECISIVE ? ` (counts from ${MIN_DECISIVE})` : ''}, p = ${Number(p.toPrecision(3))}`,
    ...(unknownCases.length > 0 ? [`Case versions unknown (no hash in the usage file): ${unknownCases.join(', ')}`] : [])
  ];
  console.log(header);
  console.log(plainTable(caseRows, caseColumns));
  console.log(`\n${plainTable(sideRows, sideColumns)}\n`);
  for (const line of lines) console.log(line);
  if (markdown) {
    fs.writeFileSync(markdown, `${header}\n\n${markdownTable(caseRows, caseColumns)}\n\n${markdownTable(sideRows, sideColumns)}\n\n${lines.join('\n\n')}\n\n${verdict}\n`);
    console.log(`wrote ${markdown}`);
  }
  console.log(verdict);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'report') {
  printReport(rest);
} else if (command === 'compare') {
  printCompare(rest);
} else {
  const sub = command === 'run' ? rest : process.argv.slice(2);
  const options = parseArgs(sub);
  if (command === 'run') options.yes = true;
  const cases = findCases(options);
  if (options.yes && !options.dryRun) runBench(options);
  else printPlan(options, cases);
}
