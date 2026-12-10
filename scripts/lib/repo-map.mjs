import { execFileSync } from 'node:child_process';
import process from 'node:process';

const MAP_LIMIT = 2000;
const MIN_CODE_FILES = 10;
const MAX_FILES_READ = 400;
const MAX_BLOB_BYTES = 200 * 1024;
const MAX_SYMBOLS_PER_FILE = 8;
const GIT_TIMEOUT_MS = 1500;
const GIT_MAX_BUFFER = 64 * 1024 * 1024;
const MAP_HEADER = 'Repo map from HEAD (exported symbols by file):';
const FILE_MODES = new Set(['100644', '100755']);
const CODE_FILE = /\.(?:[cm]?[jt]sx?|py|go|rs|rb|java|kt|cs|c|cc|cpp|h|hpp|swift|php|vue|svelte)$/;
const SKIPPED_PATH = /(?:^|\/)(?:tests?|__tests__|spec|fixtures?|vendor|node_modules|dist|build|coverage)\/|\.(?:test|spec)\.|\.min\.js$|\.d\.ts$/;
const SHARED_DIR = /(?:^|\/)(?:lib|core|utils|services|scripts|hooks|components|api)\//;
const SYMBOL_PATTERNS = [
  [/\.[cm]?[jt]sx?$/, /^export\s+(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm],
  [/\.py$/, /^(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/gm],
  [/\.go$/, /^(?:func\s+(?:\([^)]*\)\s*)?|type\s+)([A-Z]\w*)/gm],
  [/\.rs$/, /^pub\s+(?:async\s+)?(?:fn|struct|enum|trait|type|const)\s+(\w+)/gm],
  [/\.rb$/, /^\s*(?:def|class|module)\s+(?:self\.)?([A-Za-z_]\w*[?!]?)/gm]
];
const LOCKFILE_MANAGERS = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun']];
const PROJECT_RUNNERS = [['go.mod', 'go test ./...'], ['Cargo.toml', 'cargo test'], ['pyproject.toml', 'pytest'], ['pytest.ini', 'pytest'], ['tox.ini', 'pytest']];
const READ_MANIFESTS = new Set(['package.json', 'Makefile']);

const git = (root, args, input) => execFileSync('git', ['-C', root, ...args], { input, timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } });
const byPriority = (a, b) => Number(!SHARED_DIR.test(a.path)) - Number(!SHARED_DIR.test(b.path)) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

function listTree(root) {
  return git(root, ['ls-tree', '-r', '-z', '-l', '--full-tree', 'HEAD']).toString('utf8').split('\0').flatMap((record) => {
    const tab = record.indexOf('\t');
    const [mode, type, sha, size] = record.slice(0, tab).split(/\s+/);
    return tab > 0 && type === 'blob' && FILE_MODES.has(mode) ? [{ path: record.slice(tab + 1), sha, size: Number(size) }] : [];
  });
}

function readBlobs(root, entries) {
  const texts = new Map();
  if (entries.length === 0) return texts;
  const output = git(root, ['cat-file', '--batch'], entries.map((entry) => entry.sha).join('\n') + '\n');
  for (let at = 0; at < output.length;) {
    const headerEnd = output.indexOf(10, at);
    const [sha, , size] = output.subarray(at, headerEnd).toString('utf8').split(' ');
    texts.set(sha, output.subarray(headerEnd + 1, headerEnd + 1 + Number(size)).toString('utf8'));
    at = headerEnd + Number(size) + 2;
  }
  return texts;
}

function symbolLine(file, text = '') {
  const pattern = SYMBOL_PATTERNS.find(([extension]) => extension.test(file.path))?.[1];
  const symbols = pattern ? [...new Set([...text.matchAll(pattern)].map((match) => match[1]))] : [];
  if (symbols.length === 0) return [];
  const extra = symbols.length > MAX_SYMBOLS_PER_FILE ? ', +' + (symbols.length - MAX_SYMBOLS_PER_FILE) : '';
  return [file.path + ': ' + symbols.slice(0, MAX_SYMBOLS_PER_FILE).join(', ') + extra];
}

function packageTestCommand(names, packageText) {
  try {
    const script = JSON.parse(packageText)?.scripts?.test;
    if (typeof script !== 'string' || /no test specified/.test(script)) return '';
  } catch {
    return '';
  }
  return (LOCKFILE_MANAGERS.find(([lockfile]) => names.has(lockfile))?.[1] ?? 'npm') + ' test';
}

function testCommand(entries, texts) {
  const names = new Map(entries.filter((entry) => !entry.path.includes('/')).map((entry) => [entry.path, entry.sha]));
  const fromPackage = names.has('package.json') ? packageTestCommand(names, texts.get(names.get('package.json'))) : '';
  if (fromPackage) return fromPackage;
  const runner = PROJECT_RUNNERS.find(([manifest]) => names.has(manifest))?.[1];
  if (runner) return runner;
  return /^test:/m.test(texts.get(names.get('Makefile')) ?? '') ? 'make test' : '';
}

export function fitLines(lines, limit) {
  const kept = [];
  let length = -1;
  for (const line of lines) {
    if (length + line.length + 1 > limit) break;
    kept.push(line);
    length += line.length + 1;
  }
  return kept;
}

export function repoMap(root) {
  const entries = listTree(root);
  if (entries.filter((entry) => CODE_FILE.test(entry.path)).length < MIN_CODE_FILES) return '';
  const candidates = entries.filter((entry) => CODE_FILE.test(entry.path) && !SKIPPED_PATH.test(entry.path) && entry.size <= MAX_BLOB_BYTES).sort(byPriority).slice(0, MAX_FILES_READ);
  const texts = readBlobs(root, [...candidates, ...entries.filter((entry) => READ_MANIFESTS.has(entry.path))]);
  const command = testCommand(entries, texts);
  const footer = command ? ['Test command: ' + command] : [];
  const footerLength = footer.reduce((sum, line) => sum + line.length + 1, 0);
  const body = fitLines([MAP_HEADER, ...candidates.flatMap((file) => symbolLine(file, texts.get(file.sha)))], MAP_LIMIT - footerLength);
  return [...body, ...footer].join('\n');
}
