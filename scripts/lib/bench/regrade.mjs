import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { caseHashes } from './cases.mjs';
import { fail } from './fail.mjs';

const REGRADE_USAGE = 'usage: node scripts/bench.mjs regrade <results dir> --out <file> [--eval-dir <dir>]';

function yamlScalar(value) {
  const text = (value ?? '').trim();
  if (text.startsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
  if (text.startsWith('"')) return JSON.parse(text);
  return text;
}

function readGraders(caseDir) {
  const folder = path.join(caseDir, 'graders');
  if (fs.existsSync(path.join(caseDir, 'hidden'))) fail(`${path.basename(caseDir)} has hidden tests, which regrade cannot run`);
  return fs.readdirSync(folder).sort().map((name) => {
    const block = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(path.join(folder, name), 'utf8'))?.[1] ?? '';
    const fields = Object.fromEntries(block.split('\n').map((line) => /^([a-z_]+):\s*(.*)$/.exec(line)).filter(Boolean).map((match) => [match[1], match[2]]));
    if (fields.type !== 'regex') fail(`${path.basename(caseDir)}/graders/${name} is type ${fields.type ?? 'unknown'}, and regrade runs only regex graders`);
    const file = /path:\s*([^\s,}]+)/.exec(fields.target ?? '')?.[1];
    if (fields.target !== 'trace' && !file) fail(`${path.basename(caseDir)}/graders/${name} targets neither the trace nor a file`);
    return { file: fields.target === 'trace' ? null : file, pattern: new RegExp(yamlScalar(fields.pattern)), absent: fields.match === 'not_contains' };
  });
}

function regradeRun(caseDir, stem) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'regrade-'));
  try {
    const scaffold = spawnSync('bash', [path.join(caseDir, 'scaffold.sh')], { cwd: workspace, encoding: 'utf8' });
    if (scaffold.status !== 0) fail(`scaffold of ${path.basename(caseDir)} failed: ${scaffold.stderr}`);
    if (fs.statSync(`${stem}.diff`).size > 0) {
      const applied = spawnSync('git', ['apply', '--whitespace=nowarn', `${stem}.diff`], { cwd: workspace, encoding: 'utf8' });
      if (applied.status !== 0) fail(`cannot apply ${stem}.diff: ${applied.stderr}`);
    }
    const trace = fs.readFileSync(`${stem}.jsonl`, 'utf8');
    const graders = readGraders(caseDir);
    const passing = graders.filter(({ file, pattern, absent }) => {
      const target = file === null ? trace : fs.existsSync(path.join(workspace, file)) ? fs.readFileSync(path.join(workspace, file), 'utf8') : null;
      const found = target !== null && pattern.test(target);
      return absent ? !found : found;
    }).length;
    return { passed: passing === graders.length, score: passing / graders.length };
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

export function regrade(argv) {
  const [source, ...rest] = argv;
  const options = { '--out': null, '--eval-dir': 'evals-cost' };
  for (let index = 0; index < rest.length; index += 2) {
    if (!Object.hasOwn(options, rest[index]) || rest[index + 1] === undefined) fail(REGRADE_USAGE);
    options[rest[index]] = rest[index + 1];
  }
  if (!source || !options['--out']) fail(REGRADE_USAGE);
  const tracesDir = path.join(source, 'traces');
  const { meta, runs } = JSON.parse(fs.readFileSync(path.join(source, 'usage.json'), 'utf8'));
  const counts = {};
  const numbered = runs.map((entry) => {
    counts[entry.case] = (counts[entry.case] ?? 0) + 1;
    return { entry, stem: `${entry.case}-${counts[entry.case]}` };
  });
  const failedStems = numbered.filter(({ entry }) => entry.passed !== true).map(({ stem }) => stem).sort();
  const traceStems = (fs.existsSync(tracesDir) ? fs.readdirSync(tracesDir) : []).filter((name) => name.endsWith('.jsonl')).map((name) => name.slice(0, -'.jsonl'.length)).sort();
  const unmatched = [...failedStems.filter((stem) => !traceStems.includes(stem)).map((stem) => `${stem} (failed, no trace)`), ...traceStems.filter((stem) => !failedStems.includes(stem)).map((stem) => `${stem} (trace, no failed run)`)];
  if (unmatched.length > 0) fail(`failed runs do not match the trace files: ${unmatched.join(', ')}`);
  const evalDir = options['--eval-dir'];
  const regraded = numbered.filter(({ entry }) => entry.arm === 'bare').map(({ entry, stem }) => (entry.passed === true ? entry : { ...entry, ...regradeRun(path.resolve(evalDir, entry.case), path.join(tracesDir, stem)) }));
  const cases = Array.isArray(meta.cases) ? meta.cases : [...new Set(regraded.map((entry) => entry.case))];
  fs.writeFileSync(options['--out'], `${JSON.stringify({ meta: { ...meta, caseHashes: caseHashes(evalDir, cases), regradedFrom: path.basename(path.resolve(source)) }, runs: regraded }, null, 2)}\n`);
  const passed = regraded.filter((entry) => entry.passed === true).length;
  console.log(`wrote ${options['--out']}: ${passed} of ${regraded.length} bare runs pass`);
}
