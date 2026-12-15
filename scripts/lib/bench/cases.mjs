import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PLAIN_ARMS, SUFFIX } from './arms.mjs';
import { fail } from './fail.mjs';

const SKIPPED = [{ prefix: 'heldout-', bare: 'heldout-bare' }, { prefix: 'probe-', bare: 'probe-bare' }];
const HELDOUT_DIR = 'evals-cost';
const isSkipped = (name) => SKIPPED.some(({ prefix }) => name.startsWith(prefix));

function globPattern(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

export const caseGlob = (options) => (options.arm === 'bossy' ? (options.case === null ? `*${SUFFIX}` : options.case.endsWith(SUFFIX) ? options.case : `${options.case}${SUFFIX}`) : options.case);

function allCases(evalDir) {
  const root = path.resolve(evalDir);
  if (!fs.existsSync(root)) fail(`no eval dir ${evalDir}`);
  return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'case.yaml'))).sort();
}

const skipsHeldout = (options) => options.case === null && path.basename(path.resolve(options['eval-dir'])) === HELDOUT_DIR && allCases(options['eval-dir']).some(isSkipped);

export function findCases(options) {
  const evalDir = options['eval-dir'];
  const glob = caseGlob(options);
  const pattern = glob === null ? null : globPattern(glob);
  const skip = skipsHeldout(options);
  const cases = allCases(evalDir).filter((name) => pattern === null || pattern.test(name)).filter((name) => !PLAIN_ARMS.has(options.arm) || !name.endsWith(SUFFIX)).filter((name) => !skip || !isSkipped(name));
  if (cases.length === 0) fail(`no case in ${evalDir} matches ${glob ?? '*'}`);
  return cases;
}

export function delegateCases(options) {
  const evalDir = options['eval-dir'];
  const patterns = options.case === null ? null : options.case.split(',').map(globPattern);
  const cases = allCases(evalDir).filter((name) => !name.endsWith(SUFFIX) && promptTags(evalDir, name).includes('delegate') && (patterns === null || patterns.some((pattern) => pattern.test(name))));
  if (cases.length === 0) fail(`no case tagged delegate in ${evalDir} matches ${options.case ?? '*'}`);
  const lonely = cases.filter((name) => !fs.existsSync(path.resolve(evalDir, name + SUFFIX, 'case.yaml')));
  if (lonely.length > 0) fail(`no ${SUFFIX} sibling for ${lonely.join(', ')}`);
  return cases;
}

function promptTags(evalDir, name) {
  const file = path.join(path.resolve(evalDir), name, 'prompt.md');
  const line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').match(/^tags:\s*\[([^\]]*)\]/m) : null;
  return line === null ? [] : line[1].split(',').map((tag) => tag.trim()).filter(Boolean);
}

export function tagArgs(options) {
  if (PLAIN_ARMS.has(options.arm)) return ['--tag', 'bare', ...(options.case === null ? [] : SKIPPED.map(({ bare }) => bare))];
  if (!skipsHeldout(options)) return [];
  const tuning = allCases(options['eval-dir']).filter((name) => !isSkipped(name));
  const held = new Set(allCases(options['eval-dir']).filter(isSkipped).flatMap((name) => promptTags(options['eval-dir'], name)));
  const tags = [...new Set(tuning.flatMap((name) => promptTags(options['eval-dir'], name)))].sort();
  const shared = tags.filter((tag) => held.has(tag));
  if (tags.length === 0 || shared.length > 0) fail(`held-out cases need tags no tuning case has; shared: ${shared.join(', ') || 'none, tuning cases have no tags'}`);
  return ['--tag', ...tags];
}

function hashedFiles(dir, relative = '') {
  const own = (entry) => path.join(relative, entry.name);
  return fs.readdirSync(path.join(dir, relative), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => (entry.isDirectory() ? hashedFiles(dir, own(entry)) : [own(entry)]));
}

export function caseHash(evalDir, name) {
  const root = path.resolve(evalDir, name);
  const hash = createHash('sha256');
  const inputs = [...['prompt.md', 'scaffold.sh'].filter((file) => fs.existsSync(path.join(root, file))), ...['graders', 'hidden'].filter((dir) => fs.existsSync(path.join(root, dir))).flatMap((dir) => hashedFiles(root, dir))];
  for (const file of inputs) hash.update(`${file}\0${fs.readFileSync(path.join(root, file))}\0`);
  return hash.digest('hex').slice(0, 16);
}

export const caseHashes = (evalDir, names) => Object.fromEntries(names.map((name) => [name, caseHash(evalDir, name)]));
