import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { REPOSITORY_ROOT, tempDir, writeFiles } from './harness.mjs';

const SCRIPT = path.join(REPOSITORY_ROOT, 'scripts/diff-scope.mjs');
const NODE_TEST_SCRIPT = 'node --import ./tests/clean-run-env.mjs --test --test-concurrency=2 "tests/*.test.mjs"';

const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=Jane Doe', '-c', 'user.email=user@example.com', ...args], { cwd: root, encoding: 'utf8' });
const packageJson = (extra) => JSON.stringify({ name: 'demo', ...extra }, null, 2);
const lines = (count) => Array.from({ length: count }, (_, index) => `export const value${index} = ${index};`).join('\n') + '\n';

function repoWith(files) {
  const root = tempDir('diff-scope-');
  writeFiles(root, files);
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'init');
  return root;
}

function run(root, ...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
}

function scope(root, ...args) {
  const result = run(root, '--json', ...args);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('a docs-only diff needs no verification and no review', () => {
  const root = repoWith({ 'README.md': 'one\n', 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'README.md': 'two\n' });
  const result = scope(root);
  assert.deepEqual(result.verify, []);
  assert.deepEqual(result.review, { run: false, reason: 'docs only' });
  assert.deepEqual(result.e2e.specs, []);
  assert.deepEqual(result.categories.docs, ['README.md']);
});

test('node --test repo selects only the test that imports the changed file and keeps the script flags', () => {
  const root = repoWith({
    'package.json': packageJson({ scripts: { test: NODE_TEST_SCRIPT } }),
    'src/a.mjs': 'export const a = 1;\n',
    'src/b.mjs': 'export const b = 1;\n',
    'tests/a.test.mjs': "import { a } from '../src/a.mjs';\n",
    'tests/b.test.mjs': "import { b } from '../src/b.mjs';\n"
  });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  const result = scope(root);
  assert.equal(result.tests.runner, 'node');
  assert.deepEqual(result.tests.files, ['tests/a.test.mjs']);
  assert.deepEqual(result.tests.commands, ['node --import ./tests/clean-run-env.mjs --test --test-concurrency=2 tests/a.test.mjs']);
  assert.deepEqual(result.verify, result.tests.commands);
});

test('a hidden eval test runs only inside its scaffold, so verify never names it', () => {
  const root = repoWith({
    'package.json': packageJson({ scripts: { test: NODE_TEST_SCRIPT } }),
    'src/a.mjs': 'export const a = 1;\n',
    'tests/a.test.mjs': "import { a } from '../src/a.mjs';\n",
    'evals/demo/hidden/a.test.mjs': "import { a } from '../../../src/a.mjs';\n"
  });
  writeFiles(root, { 'evals/demo/hidden/a.test.mjs': "import { a } from '../../../src/a.mjs';\nconsole.log(a);\n" });
  const result = scope(root);
  assert.ok(!result.tests.files.includes('evals/demo/hidden/a.test.mjs'));
  assert.ok(result.verify.every((command) => !command.includes('hidden/')), result.verify.join('\n'));
});

test('a caller is listed and a changed package.json runs the full test command', () => {
  const root = repoWith({
    'package.json': packageJson({ scripts: { test: NODE_TEST_SCRIPT } }),
    'src/a.mjs': 'export const a = 1;\n',
    'src/use.mjs': "import { a } from './a.mjs';\n"
  });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  assert.deepEqual(scope(root).callers, ['src/use.mjs']);
  writeFiles(root, { 'package.json': packageJson({ scripts: { test: NODE_TEST_SCRIPT }, private: true }) });
  assert.deepEqual(scope(root).tests.commands, ['npm test']);
});

test('vitest repo runs vitest related with the changed file and its test', () => {
  const root = repoWith({
    'package.json': packageJson({ devDependencies: { vitest: '^3.0.0' }, scripts: { test: 'vitest' } }),
    'src/a.ts': 'export const a = 1;\n',
    'src/a.test.ts': "import { a } from './a';\n"
  });
  writeFiles(root, { 'src/a.ts': 'export const a = 2;\n' });
  const result = scope(root);
  assert.equal(result.tests.runner, 'vitest');
  assert.deepEqual(result.tests.commands, ['npx vitest related --run src/a.ts src/a.test.ts']);
});

const PLAYWRIGHT_FILES = {
  'playwright.config.ts': 'export default {};\n',
  'app/checkout/page.tsx': 'export default function Page() { return null; }\n',
  'src/util.ts': 'export const util = 1;\n',
  'e2e/checkout.spec.ts': "import { test } from '@playwright/test';\ntest('x', async ({ page }) => { await page.goto('/checkout'); });\n",
  'e2e/home.spec.ts': "import { test } from '@playwright/test';\ntest('y', async ({ page }) => { await page.goto('/'); });\n"
};

test('a ui change selects only the spec that visits its route', () => {
  const root = repoWith(PLAYWRIGHT_FILES);
  writeFiles(root, { 'app/checkout/page.tsx': 'export default function Page() { return 1; }\n' });
  const result = scope(root);
  assert.deepEqual(result.e2e.specs, ['e2e/checkout.spec.ts']);
  assert.equal(result.e2e.command, 'npx playwright test e2e/checkout.spec.ts --reporter=line');
  assert.deepEqual(result.tests.files, []);
  assert.equal(result.verify.at(-1), result.e2e.command);
});

const CALLER_FILES = {
  'package.json': packageJson({ devDependencies: { '@playwright/test': '1.0.0' } }),
  'playwright.config.ts': 'export default {};\n',
  'components/StatusBadge.tsx': 'export const StatusBadge = () => null;\n',
  'app/dashboard/page.tsx': "import { StatusBadge } from '../../components/StatusBadge';\nexport default () => StatusBadge;\n",
  'e2e/dashboard.spec.ts': "import { test } from '@playwright/test';\ntest('d', async ({ page }) => { await page.goto('/dashboard'); });\n"
};

test('a spec that visits the route of a direct caller covers the changed component', () => {
  const root = repoWith(CALLER_FILES);
  writeFiles(root, { 'components/StatusBadge.tsx': 'export const StatusBadge = () => 1;\n' });
  const result = scope(root);
  assert.deepEqual(result.e2e.specs, ['e2e/dashboard.spec.ts']);
  assert.equal(result.e2e.command, 'npx playwright test e2e/dashboard.spec.ts --reporter=line');
});

test('a changed component whose caller page no spec visits gets no Playwright command', () => {
  const root = repoWith({ ...CALLER_FILES, 'e2e/dashboard.spec.ts': CALLER_FILES['e2e/dashboard.spec.ts'].replace('/dashboard', '/other') });
  writeFiles(root, { 'components/StatusBadge.tsx': 'export const StatusBadge = () => 1;\n' });
  const result = scope(root);
  assert.deepEqual(result.e2e.specs, []);
  assert.equal(result.e2e.command, null);
});

test('a logic-only change runs no spec and a repo without config says so', () => {
  const root = repoWith(PLAYWRIGHT_FILES);
  writeFiles(root, { 'src/util.ts': 'export const util = 2;\n' });
  const result = scope(root);
  assert.deepEqual(result.e2e.specs, []);
  assert.equal(result.e2e.reason, 'no ui or api change');
  const bare = repoWith({ 'src/util.ts': 'export const util = 1;\n' });
  writeFiles(bare, { 'src/util.ts': 'export const util = 2;\n' });
  assert.equal(scope(bare).e2e.reason, 'no Playwright config');
});

test('a ui change that no spec covers says so', () => {
  const root = repoWith(PLAYWRIGHT_FILES);
  writeFiles(root, { 'app/settings/page.tsx': 'export default function Page() { return null; }\n' });
  const result = scope(root);
  assert.deepEqual(result.e2e.specs, []);
  assert.equal(result.e2e.reason, 'no spec covers 1 ui/api files: typecheck plus one targeted check');
});

test('a small change under an auth path is a boundary that still gets a review, a small change elsewhere gets none', () => {
  const root = repoWith({ 'src/auth/session.ts': 'export const s = 1;\n', 'src/other.ts': 'export const o = 1;\n' });
  writeFiles(root, { 'src/auth/session.ts': 'export const s = 2;\n' });
  const result = scope(root);
  assert.deepEqual(result.boundaries, [{ path: 'src/auth/session.ts', kind: 'auth' }]);
  assert.equal(result.review.run, true);
  writeFiles(root, { 'src/auth/session.ts': 'export const s = 1;\n', 'src/other.ts': 'export const o = 2;\n' });
  assert.deepEqual(scope(root).review, { run: false, reason: '+1 -1 lines' });
});

const TESTED = { 'package.json': packageJson({ scripts: { test: NODE_TEST_SCRIPT } }) };
const TEST_OF_A = { 'tests/a.test.mjs': "import '../src/a.mjs';\n" };
const REVIEW_PAIRS = [
  ['a tested diff over 40 lines', { 'src/a.mjs': 45 }, TEST_OF_A, 'sonnet/medium', '+45 -1 lines, big'],
  ['an untested diff over 40 lines', { 'src/a.mjs': 45 }, {}, 'sonnet/high', '+45 -1 lines, big, no-proof'],
  ['an untested diff over 40 lines under vitest', { 'src/a.mjs': 45 }, { 'package.json': packageJson({ devDependencies: { vitest: '^3.0.0' } }) }, 'sonnet/high', '+45 -1 lines, big, no-proof'],
  ['a tested diff in 3 modules', { 'src/a.mjs': 45, 'lib/b.mjs': 2, 'cli/c.mjs': 2 }, TEST_OF_A, 'sonnet/high', '+49 -3 lines, big, coupled'],
  ['a small tested change at a boundary', { 'src/auth/a.mjs': 2 }, { 'tests/a.test.mjs': "import '../src/auth/a.mjs';\n" }, 'opus/medium', 'boundary auth src/auth/a.mjs'],
  ['a large untested change at a boundary', { 'src/auth/a.mjs': 45 }, {}, 'opus/high', 'boundary auth src/auth/a.mjs, big, no-proof'],
  ['a large untested change in 3 modules at a boundary', { 'src/auth/a.mjs': 45, 'lib/b.mjs': 2, 'cli/c.mjs': 2 }, {}, 'opus/xhigh', 'boundary auth src/auth/a.mjs, big, coupled, no-proof']
];

for (const [what, changed, tests, pair, reason] of REVIEW_PAIRS) {
  test(`the review of ${what} runs at ${pair}`, () => {
    const files = Object.keys(changed);
    const root = repoWith({ ...TESTED, ...tests, ...Object.fromEntries(files.map((file) => [file, 'export const old = 1;\n'])) });
    writeFiles(root, Object.fromEntries(files.map((file) => [file, lines(changed[file])])));
    const [model, effort] = pair.split('/');
    assert.deepEqual(scope(root).review, { run: true, model, effort, reason, files: files.toSorted() });
  });
}

test('test lines make a review run but do not raise its effort', () => {
  const root = repoWith({ ...TESTED, ...TEST_OF_A, 'src/a.mjs': 'export const old = 1;\n' });
  writeFiles(root, { 'src/a.mjs': 'export const old = 2;\n', 'tests/a.test.mjs': "import '../src/a.mjs';\n" + lines(60) });
  const { model, effort, reason } = scope(root).review;
  assert.deepEqual({ model, effort, reason }, { model: 'sonnet', effort: 'low', reason: '+61 -1 lines' });
});

function reviewRunsSolo(files, changed, tests) {
  const root = repoWith({ ...TESTED, ...tests, ...Object.fromEntries(files.map((file) => [file, 'export const old = 1;\n'])) });
  writeFiles(root, Object.fromEntries(files.map((file) => [file, lines(changed)])));
  const { review } = scope(root, '--solo');
  if (review.run) assert.deepEqual(review, scope(root).review);
  return review.run;
}

const testOf = (file) => ({ 'tests/a.test.mjs': `import '../${file}';\n` });
const SOLO_REVIEWS = [
  ['skips a tested change over 40 lines', 'src/a.mjs', 45, true, false],
  ['skips a tested change to money code', 'src/fees.mjs', 45, true, false],
  ['keeps a change to auth code', 'src/auth/a.mjs', 2, true, true],
  ['keeps a change to parser code', 'src/parser.mjs', 2, true, true],
  ['keeps a change to money code that is auth code too', 'src/auth/billing.mjs', 2, true, true],
  ['keeps an untested change over 40 lines', 'src/a.mjs', 45, false, true],
  ['keeps an untested change to money code', 'src/fees.mjs', 45, false, true],
  ['skips a tested change of 400 lines', 'src/a.mjs', 400, true, false],
  ['keeps a tested change of 401 lines', 'src/a.mjs', 401, true, true]
];

for (const [what, file, changed, isTested, runs] of SOLO_REVIEWS) {
  test(`--solo ${what}`, () => {
    assert.equal(reviewRunsSolo([file], changed, isTested ? testOf(file) : {}), runs);
  });
}

test('--solo counts deleted lines too, and a changed line once', () => {
  const root = repoWith({ ...TESTED, ...TEST_OF_A, 'src/a.mjs': lines(401) });
  writeFiles(root, { 'src/a.mjs': 'export const a = 1;\n' });
  assert.equal(scope(root, '--solo').review.run, true);
  writeFiles(root, { 'src/a.mjs': lines(401).replaceAll('= ', '= 1 + ').split('\n').slice(0, 300).join('\n') + '\n' + lines(401).split('\n').slice(300).join('\n') });
  assert.equal(scope(root, '--solo').review.run, false);
});

test('simplify runs on more than 40 added code lines only, in a new file too', () => {
  const root = repoWith({ 'src/big.ts': 'export const x = 1;\n' });
  writeFiles(root, { 'src/big.ts': lines(45) });
  assert.equal(scope(root).simplify.run, true);
  writeFiles(root, { 'src/big.ts': 'export const x = 1;\nexport const y = 2;\nexport const z = 3;\n' });
  assert.equal(scope(root).simplify.run, false);
  assert.match(scope(root).simplify.reason, /^2 added code lines$/);
  writeFiles(root, { 'src/big.ts': 'export const x = 1;\n', 'src/fresh.ts': lines(5) });
  assert.equal(scope(root).simplify.run, false);
  writeFiles(root, { 'src/fresh.ts': lines(40) });
  assert.equal(scope(root).simplify.run, false);
  writeFiles(root, { 'src/fresh.ts': lines(41) });
  assert.equal(scope(root).simplify.run, true);
});

test('an untracked file is counted and a deleted file never appears in a command', () => {
  const root = repoWith({
    'package.json': packageJson({ devDependencies: { vitest: '^3.0.0' } }),
    'src/gone.ts': 'export const g = 1;\n',
    'src/keep.ts': 'export const k = 1;\n'
  });
  rmSync(path.join(root, 'src/gone.ts'));
  writeFiles(root, { 'src/new.ts': 'export const n = 1;\nexport const m = 2;\n' });
  const result = scope(root);
  const byPath = Object.fromEntries(result.files.map((file) => [file.path, file]));
  assert.equal(byPath['src/new.ts'].status, 'A');
  assert.equal(byPath['src/new.ts'].added, 2);
  assert.equal(byPath['src/gone.ts'].status, 'D');
  assert.equal(result.verify.some((command) => command.includes('gone')), false);
  assert.ok(result.verify.some((command) => command.includes('src/new.ts')));
});

test('--base picks up committed changes', () => {
  const root = repoWith({ 'src/a.mjs': 'export const a = 1;\n' });
  const first = git(root, 'rev-parse', 'HEAD').trim();
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  git(root, 'commit', '-q', '-am', 'second');
  assert.deepEqual(scope(root).files, []);
  assert.deepEqual(scope(root).review, { run: false, reason: 'no changes' });
  assert.deepEqual(scope(root, '--base', first).files.map((file) => file.path), ['src/a.mjs']);
});

test('a bad flag, an unknown ref and a directory outside git all exit 2 with one line', () => {
  const root = repoWith({ 'src/a.mjs': 'export const a = 1;\n' });
  for (const result of [run(root, '--nope'), run(root, '--base', 'no-such-ref'), run(tempDir('plain-'))]) {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trim().split('\n').length, 1);
  }
});

test('pytest and go commands name only the related test files and changed directories', () => {
  const python = repoWith({
    'pyproject.toml': '[project]\nname = "demo"\n',
    'src/pkg/a.py': 'X = 1\n',
    'src/pkg/b.py': 'Y = 1\n',
    'tests/test_a.py': 'from pkg.a import X\n',
    'tests/test_b.py': 'from pkg.b import Y\n'
  });
  writeFiles(python, { 'src/pkg/a.py': 'X = 2\n' });
  const pytest = scope(python);
  assert.equal(pytest.tests.runner, 'pytest');
  assert.deepEqual(pytest.tests.commands, ['pytest tests/test_a.py']);
  const golang = repoWith({ 'go.mod': 'module demo\n', 'pkg/a/a.go': 'package a\n', 'pkg/b/b.go': 'package b\n' });
  writeFiles(golang, { 'pkg/a/a.go': 'package a\n\nvar X = 1\n', 'pkg/b/b_test.go': 'package b\n' });
  const result = scope(golang);
  assert.equal(result.tests.runner, 'go');
  assert.deepEqual(result.tests.commands, ['go test ./pkg/a ./pkg/b']);
});

test('typecheck uses the package script first and tsc when only tsconfig exists', () => {
  const withTsconfig = repoWith({ 'tsconfig.json': '{}\n', 'src/a.ts': 'export const a = 1;\n' });
  writeFiles(withTsconfig, { 'src/a.ts': 'export const a = 2;\n' });
  assert.equal(scope(withTsconfig).typecheck, 'npx tsc --noEmit');
  const withScript = repoWith({
    'package.json': packageJson({ scripts: { typecheck: 'tsc -b' } }),
    'tsconfig.json': '{}\n',
    'src/a.ts': 'export const a = 1;\n'
  });
  writeFiles(withScript, { 'src/a.ts': 'export const a = 2;\n' });
  const result = scope(withScript);
  assert.equal(result.typecheck, 'npm run typecheck');
  assert.equal(result.verify[0], 'npm run typecheck');
  const plain = repoWith({ 'src/a.ts': 'export const a = 1;\n' });
  writeFiles(plain, { 'src/a.ts': 'export const a = 2;\n' });
  assert.equal(scope(plain).typecheck, null);
});

test('the text form prints one line per section', () => {
  const root = repoWith({ 'src/a.mjs': 'export const a = 1;\n', 'README.md': 'x\n' });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  const result = run(root);
  assert.equal(result.status, 0);
  const text = result.stdout.split('\n');
  assert.equal(text[0], 'base HEAD: 1 files (logic 1)');
  for (const prefix of ['boundaries:', 'verify:', 'e2e:', 'review:', 'simplify:']) assert.ok(text.some((line) => line.startsWith(prefix)), prefix);
});

test('the simplify line carries the steps only when the pass runs', () => {
  const root = repoWith({ 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  const simplifyLine = () => run(root).stdout.split('\n').find((line) => line.startsWith('simplify:'));
  assert.equal(simplifyLine(), 'simplify: no (1 added code lines)');
  writeFiles(root, { 'src/b.mjs': lines(41) });
  const line = simplifyLine();
  assert.match(line, /^simplify: yes \(42 added code lines\): inside the diff only, /);
  for (const step of ['duplication', 'two jobs', 'reading, writing and showing', 'cap', 'error']) assert.ok(line.includes(step), step);
});

test('markdown under a spec folder is docs, and a new image is no reason to simplify', () => {
  const root = repoWith({ 'skills/spec/SKILL.md': 'one\n', 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'skills/spec/SKILL.md': 'two\n', 'assets/logo.png': 'png\n' });
  const result = scope(root);
  assert.deepEqual(result.categories.docs, ['skills/spec/SKILL.md']);
  assert.equal(result.simplify.run, false);
});

test('a boundary needs a whole word, also in camelCase names', () => {
  const root = repoWith({ 'skills/author/run.mjs': 'export const a = 1;\n', 'src/AuthProvider.tsx': 'export const b = 1;\n' });
  writeFiles(root, { 'skills/author/run.mjs': 'export const a = 2;\n', 'src/AuthProvider.tsx': 'export const b = 2;\n' });
  assert.deepEqual(scope(root).boundaries, [{ path: 'src/AuthProvider.tsx', kind: 'auth' }]);
});

test('a package imports alias and a caller test both select tests', () => {
  const root = repoWith({
    'package.json': packageJson({ imports: { '#git': './lib/git.mjs' }, scripts: { test: NODE_TEST_SCRIPT } }),
    'lib/git.mjs': 'export const git = 1;\n',
    'src/use.mjs': "import { git } from '#git';\n",
    'tests/git.test.mjs': "import { git } from '#git';\n",
    'tests/use.test.mjs': "import '../src/use.mjs';\n",
    'tests/other.test.mjs': "import '../src/other.mjs';\n"
  });
  writeFiles(root, { 'lib/git.mjs': 'export const git = 2;\n' });
  const result = scope(root);
  assert.deepEqual(result.callers, ['src/use.mjs']);
  assert.deepEqual(result.tests.files, ['tests/git.test.mjs', 'tests/use.test.mjs']);
});


test('a pure rename is not a new code file and adds no lines, an edited rename counts only its edit', () => {
  const root = repoWith({ 'src/big.ts': lines(45) });
  git(root, 'mv', 'src/big.ts', 'src/renamed.ts');
  const result = scope(root);
  assert.deepEqual(result.files.map(({ path: file, status, added, deleted }) => ({ file, status, added, deleted })), [{ file: 'src/renamed.ts', status: 'R', added: 0, deleted: 0 }]);
  assert.equal(result.simplify.run, false);
  writeFiles(root, { 'src/renamed.ts': lines(45) + 'export const extra = 1;\n' });
  const edited = scope(root).files;
  assert.deepEqual(edited.map(({ path: file, status, added, deleted }) => ({ file, status, added, deleted })), [{ file: 'src/renamed.ts', status: 'R', added: 1, deleted: 0 }]);
});

test('a renamed file keeps its old path so callers of the old path are listed and the checker reviews them', () => {
  const root = repoWith({ 'src/foo.js': 'export const foo = 1;\n', 'src/use.js': "import { foo } from './foo.js';\nexport default foo;\n" });
  git(root, 'mv', 'src/foo.js', 'src/bar.js');
  const result = scope(root);
  assert.deepEqual(result.callers, ['src/use.js']);
  assert.deepEqual(result.checker, { run: true, reason: 'renames with callers' });
  assert.equal(result.simplify.run, false);
});

test('checker skips a docs-only diff', () => {
  const root = repoWith({ 'README.md': 'one\n', 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'README.md': 'two\n' });
  assert.deepEqual(scope(root).checker, { run: false, reason: 'docs only' });
});

test('checker runs on a boundary even for a small diff', () => {
  const root = repoWith({ 'src/auth/session.ts': 'export const s = 1;\n' });
  writeFiles(root, { 'src/auth/session.ts': 'export const s = 2;\n' });
  assert.deepEqual(scope(root).checker, { run: true, reason: 'boundary auth src/auth/session.ts' });
});

test('checker skips renames only and skips a small diff', () => {
  const root = repoWith({ 'src/big.ts': lines(45) });
  git(root, 'mv', 'src/big.ts', 'src/renamed.ts');
  assert.deepEqual(scope(root).checker, { run: false, reason: 'renames only' });
  const small = repoWith({ 'src/a.ts': 'export const a = 1;\n' });
  writeFiles(small, { 'src/a.ts': 'export const a = 2;\n' });
  assert.deepEqual(scope(small).checker, { run: false, reason: '+1 -1 lines' });
});

test('checker and review run on a larger diff and the text form names the review pair, files and callers', () => {
  const root = repoWith({ 'src/big.ts': 'export const x = 1;\n', 'src/use.ts': "import './big';\n" });
  writeFiles(root, { 'src/big.ts': lines(45) });
  assert.deepEqual(scope(root).checker, { run: true, reason: '+45 -1 lines' });
  const text = run(root).stdout.split('\n');
  const review = text.findIndex((line) => line.startsWith('review:'));
  assert.equal(text[review], 'review: run sonnet/high (+45 -1 lines, big, no-proof) src/big.ts; callers src/use.ts');
  assert.equal(text[review + 1], 'checker: run (+45 -1 lines)');
  writeFiles(root, { 'src/big.ts': 'export const x = 1;\n' });
  writeFiles(root, { 'README.md': 'x\n' });
  const skipped = run(root).stdout.split('\n');
  assert.ok(skipped.includes('checker: skip (docs only)'));
  assert.ok(skipped.includes('review: skip (docs only)'));
});

test('--out writes the json scope to a new folder and still prints the text form', () => {
  const root = repoWith({ 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  const target = path.join(tempDir('out-'), 'nested/dir/scope.json');
  const result = run(root, '--out', target);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.startsWith('base HEAD: 1 files'));
  assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')), scope(root));
});

const SPEC_VISIT = (route) => "import { test } from '@playwright/test';\ntest('x', async ({ page }) => { await page.goto('" + route + "'); });\n";
const PAGE = 'export default function Page() { return null; }\n';
const CHANGED_PAGE = 'export default function Page() { return 1; }\n';

test('a dynamic route segment matches any one segment and a catch-all matches the rest', () => {
  const files = { 'playwright.config.ts': 'export default {};\n', 'e2e/home.spec.ts': SPEC_VISIT('/'), 'e2e/about.spec.ts': SPEC_VISIT('/en/about'), 'e2e/shop.spec.ts': SPEC_VISIT('/shop/a/b') };
  const root = repoWith({ ...files, 'app/[locale]/about/page.tsx': PAGE, 'app/shop/[...slug]/page.tsx': PAGE });
  writeFiles(root, { 'app/[locale]/about/page.tsx': CHANGED_PAGE });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/about.spec.ts']);
  writeFiles(root, { 'app/[locale]/about/page.tsx': PAGE, 'app/shop/[...slug]/page.tsx': CHANGED_PAGE });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/shop.spec.ts']);
});

test('a layout covers every route under its folder and a root layout covers every spec', () => {
  const root = repoWith({ ...PLAYWRIGHT_FILES, 'e2e/post.spec.ts': SPEC_VISIT('/blog/post'), 'app/blog/layout.tsx': PAGE, 'app/layout.tsx': PAGE, 'routes/shop/+layout.svelte': '<slot />\n' });
  writeFiles(root, { 'app/blog/layout.tsx': CHANGED_PAGE });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/post.spec.ts']);
  writeFiles(root, { 'app/blog/layout.tsx': PAGE, 'app/layout.tsx': CHANGED_PAGE });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/checkout.spec.ts', 'e2e/home.spec.ts', 'e2e/post.spec.ts']);
  writeFiles(root, { 'app/layout.tsx': PAGE, 'e2e/shop.spec.ts': SPEC_VISIT('/shop') });
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'shop spec');
  writeFiles(root, { 'routes/shop/+layout.svelte': '<slot></slot>\n' });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/shop.spec.ts']);
});

test('a tailwind config or a globals.css selects every spec and says why', () => {
  const root = repoWith({ ...PLAYWRIGHT_FILES, 'tailwind.config.ts': 'export default {};\n', 'src/app/globals.css': 'body {}\n' });
  writeFiles(root, { 'tailwind.config.ts': 'export default { a: 1 };\n' });
  let result = scope(root).e2e;
  assert.deepEqual(result.specs, ['e2e/checkout.spec.ts', 'e2e/home.spec.ts']);
  assert.equal(result.reason, 'tailwind.config.ts changed, so every spec runs');
  writeFiles(root, { 'tailwind.config.ts': 'export default {};\n', 'src/app/globals.css': 'body { margin: 0; }\n' });
  result = scope(root).e2e;
  assert.deepEqual(result.specs, ['e2e/checkout.spec.ts', 'e2e/home.spec.ts']);
  assert.equal(result.reason, 'src/app/globals.css changed, so every spec runs');
});

test('a spec that imports a local fixture module wrapping @playwright/test still counts as a spec', () => {
  const root = repoWith({
    'playwright.config.ts': 'export default {};\n',
    'e2e/fixtures.ts': "import { test as base } from '@playwright/test';\nexport const test = base;\n",
    'e2e/about.spec.ts': "import { test } from './fixtures';\ntest('x', async ({ page }) => { await page.goto('/about'); });\n",
    'app/about/page.tsx': PAGE
  });
  writeFiles(root, { 'app/about/page.tsx': CHANGED_PAGE });
  assert.deepEqual(scope(root).e2e.specs, ['e2e/about.spec.ts']);
});

test('an invalid package.json is reported as a warning in both forms', () => {
  const root = repoWith({ 'package.json': '{ nope', 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(root, { 'src/a.mjs': 'export const a = 2;\n' });
  assert.deepEqual(scope(root).warnings, ['invalid package.json: package.json']);
  assert.ok(run(root).stdout.split('\n').includes('warning: invalid package.json: package.json'));
  const valid = repoWith({ 'package.json': packageJson(), 'src/a.mjs': 'export const a = 1;\n' });
  writeFiles(valid, { 'src/a.mjs': 'export const a = 2;\n' });
  assert.deepEqual(scope(valid).warnings, []);
});

test('the lockfile picks the package manager for test, typecheck and Playwright commands', () => {
  const cases = [
    ['pnpm-lock.yaml', 'pnpm exec vitest related --run src/a.ts src/a.test.ts', 'pnpm run typecheck', 'pnpm exec playwright test'],
    ['yarn.lock', 'yarn vitest related --run src/a.ts src/a.test.ts', 'yarn run typecheck', 'yarn playwright test'],
    ['bun.lock', 'bunx vitest related --run src/a.ts src/a.test.ts', 'bun run typecheck', 'bunx playwright test'],
    ['bun.lockb', 'bunx vitest related --run src/a.ts src/a.test.ts', 'bun run typecheck', 'bunx playwright test'],
    ['package-lock.json', 'npx vitest related --run src/a.ts src/a.test.ts', 'npm run typecheck', 'npx playwright test']
  ];
  for (const [lockfile, tests, typecheck, playwright] of cases) {
    const root = repoWith({
      [lockfile]: 'lock\n',
      'package.json': packageJson({ devDependencies: { vitest: '^3.0.0' }, scripts: { test: 'vitest', typecheck: 'tsc -b' } }),
      'playwright.config.ts': 'export default {};\n',
      'src/a.ts': 'export const a = 1;\n',
      'src/a.test.ts': "import { a } from './a';\n",
      'e2e/a.spec.ts': "import { test } from '@playwright/test';\nimport { a } from '../src/a';\n"
    });
    writeFiles(root, { 'src/a.ts': 'export const a = 2;\n', 'e2e/a.spec.ts': "import { test } from '@playwright/test';\nimport { a } from '../src/a';\ntest('a', () => {});\n" });
    const result = scope(root);
    assert.deepEqual(result.tests.commands, [tests], lockfile);
    assert.equal(result.typecheck, typecheck, lockfile);
    assert.equal(result.e2e.command, `${playwright} e2e/a.spec.ts --reporter=line`, lockfile);
  }
});

test('a changed package.json runs the full test command of the lockfile package manager', () => {
  const runs = [['pnpm-lock.yaml', 'pnpm test'], ['yarn.lock', 'yarn test'], ['bun.lock', 'bun run test'], ['package-lock.json', 'npm test']];
  for (const [lockfile, command] of runs) {
    const root = repoWith({ [lockfile]: 'lock\n', 'package.json': packageJson({ scripts: { test: 'mocha' } }), 'src/a.js': 'export const a = 1;\n' });
    writeFiles(root, { 'package.json': packageJson({ scripts: { test: 'mocha --bail' } }) });
    assert.deepEqual(scope(root).tests.commands, [command], lockfile);
  }
});

test('typecheck without a script runs tsc through the lockfile package manager', () => {
  const root = repoWith({ 'pnpm-lock.yaml': 'lock\n', 'tsconfig.json': '{}\n', 'src/a.ts': 'export const a = 1;\n' });
  writeFiles(root, { 'src/a.ts': 'export const a = 2;\n' });
  assert.equal(scope(root).typecheck, 'pnpm exec tsc --noEmit');
});

const NO_BEHAVIOUR = ['README.md', 'pnpm-lock.yaml', 'go.sum', 'public/logo.svg', 'public/data.json', 'data/rates.csv', 'src/__snapshots__/a.snap'];

test('checker counts no docs, lockfile, data or asset lines', () => {
  const root = repoWith({ 'src/a.ts': 'export const a = 1;\n', ...Object.fromEntries(NO_BEHAVIOUR.map((file) => [file, 'x\n'])) });
  writeFiles(root, { 'src/a.ts': 'export const a = 2;\n', ...Object.fromEntries(NO_BEHAVIOUR.map((file) => [file, lines(60)])) });
  assert.deepEqual(scope(root).checker, { run: false, reason: '+1 -1 lines' });
});

for (const file of ['lib/cart.dart', '.github/workflows/deploy.yml', 'Dockerfile', 'infra/main.tf', 'src/Main.scala', 'Makefile']) {
  test(`a large change in ${file} gets a checker and a review, whatever its file type`, () => {
    const root = repoWith({ [file]: 'old\n' });
    writeFiles(root, { [file]: lines(45) });
    const { checker, review } = scope(root);
    assert.deepEqual(checker, { run: true, reason: '+45 -1 lines' });
    assert.deepEqual(review, { run: true, model: 'sonnet', effort: 'high', reason: '+45 -1 lines, big, no-proof', files: [file] });
  });
}

test('more than 40 added lines in a code file of any type are a reason to simplify, a new binary file is not', () => {
  const root = repoWith({ 'lib/cart.dart': 'old\n' });
  writeFiles(root, { 'assets/intro.bin': 'a\0b\n' });
  assert.equal(scope(root).simplify.run, false);
  writeFiles(root, { 'lib/price.dart': lines(41) });
  assert.deepEqual(scope(root).simplify, { run: true, reason: '41 added code lines' });
});

test('input, parser and validate are boundary words', () => {
  const files = ['src/parser.ts', 'src/validateInput.ts', 'src/userInput.ts', 'src/parsed.ts', 'src/validation.ts', 'src/parsers/csv.ts'];
  const root = repoWith(Object.fromEntries(files.map((file) => [file, 'export const a = 1;\n'])));
  writeFiles(root, Object.fromEntries(files.map((file) => [file, 'export const a = 2;\n'])));
  assert.deepEqual(scope(root).boundaries, [
    { path: 'src/parser.ts', kind: 'input' },
    { path: 'src/parsers/csv.ts', kind: 'input' },
    { path: 'src/userInput.ts', kind: 'input' },
    { path: 'src/validateInput.ts', kind: 'input' },
    { path: 'src/validation.ts', kind: 'input' }
  ]);
});

const BOUNDARY_TABLE = {
  'src/fees.js': 'money',
  'src/pricing.ts': 'money',
  'src/discount.ts': 'money',
  'src/refunds.ts': 'money',
  'src/billing/total.ts': 'money',
  'src/checkout.ts': 'none',
  'scripts/lib/diff-scope/checkout.mjs': 'none',
  'src/upload.ts': 'input',
  'src/webhook.ts': 'input',
  'src/CSVUpload.ts': 'input',
  'src/JWTAuth.ts': 'auth',
  'src/userInput.ts': 'input',
  'src/routes/input.ts': 'input',
  'app/input.py': 'input',
  'src/components/TextInput.tsx': 'none',
  'src/components/validateInput.tsx': 'input',
  'src/styles/tokens.css': 'none',
  'src/styles/tokens.css.map': 'none',
  'src/styles/tokens.scss.map': 'none',
  'src/theme/tokens.json': 'none',
  'src/theme/dark.tokens.json': 'none',
  'design-tokens.json': 'none',
  'packages/designTokens/color.json': 'none',
  'tokens/color.json': 'none',
  'src/auth/tokens.json': 'auth',
  'src/styles/color-tokens.json': 'none',
  'design-token.json': 'none',
  'config/token.json': 'auth',
  'config/tokens.json': 'auth',
  'config/refresh.tokens.json': 'auth',
  'config/github.tokens.json': 'auth',
  'tokens/access-token.json': 'auth',
  'config/access-tokens.json': 'auth',
  'secrets/tokens.json': 'auth, secrets',
  'src/tokens.ts': 'auth',
  'src/components/TokenList.tsx': 'auth',
  'src/delete-user.ts': 'none',
  'db/migrations/001.sql': 'stored-format'
};

test('each path gets its boundary or none', () => {
  const files = Object.keys(BOUNDARY_TABLE);
  const root = repoWith(Object.fromEntries(files.map((file) => [file, 'a\n'])));
  writeFiles(root, Object.fromEntries(files.map((file) => [file, 'b\n'])));
  const { boundaries } = scope(root);
  const kindsOf = (file) => boundaries.filter((boundary) => boundary.path === file).map(({ kind }) => kind).join(', ') || 'none';
  assert.deepEqual(Object.fromEntries(files.map((file) => [file, kindsOf(file)])), BOUNDARY_TABLE);
});

test('--committed counts only what was committed since the base and names what it leaves out', () => {
  const root = repoWith({ 'src/auth/login.ts': 'a\n', 'src/util.ts': 'a\n' });
  const base = git(root, 'rev-parse', 'HEAD').trim();
  writeFiles(root, { 'src/util.ts': 'b\n' });
  git(root, 'commit', '-q', '-m', 'run', '--', 'src/util.ts');
  writeFiles(root, { 'src/auth/login.ts': 'open work\n', 'src/draft.ts': lines(50) });
  const committed = scope(root, '--base', base, '--committed');
  assert.equal(committed.base, `${base}..HEAD`);
  assert.deepEqual(committed.files.map((file) => file.path), ['src/util.ts']);
  assert.deepEqual(committed.boundaries, []);
  assert.equal(committed.simplify.run, false);
  assert.deepEqual(committed.warnings, ['uncommitted, so left out: src/auth/login.ts src/draft.ts']);
  assert.deepEqual(scope(root, '--base', base).files.map((file) => file.path), ['src/auth/login.ts', 'src/draft.ts', 'src/util.ts']);
});

test('--committed runs no test and names no caller that is not committed', () => {
  const root = repoWith({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }), 'src/util.js': 'export const a = 1;\n' });
  const base = git(root, 'rev-parse', 'HEAD').trim();
  writeFiles(root, { 'src/util.js': 'export const a = 2;\n' });
  git(root, 'commit', '-q', '-m', 'run', '--', 'src/util.js');
  writeFiles(root, { 'tests/open.test.js': "import '../src/util.js';\n", 'tests/staged.test.js': "import '../src/util.js';\n", 'src/open.js': "import './util.js';\n" });
  git(root, 'add', 'tests/staged.test.js');
  const committed = scope(root, '--base', base, '--committed');
  assert.deepEqual(committed.tests.files, []);
  assert.deepEqual(committed.callers, []);
  assert.deepEqual(scope(root, '--base', base).tests.files, ['tests/open.test.js', 'tests/staged.test.js']);
});

test('a test path with a space or a quote is quoted for a POSIX shell', () => {
  const root = repoWith({
    'package.json': packageJson({ devDependencies: { vitest: '^3.0.0' }, scripts: { test: 'vitest' } }),
    "src/it's here.ts": 'export const a = 1;\n'
  });
  writeFiles(root, { "src/it's here.ts": 'export const a = 2;\n' });
  assert.deepEqual(scope(root).tests.commands, ["npx vitest related --run 'src/it'\\''s here.ts'"]);
});
