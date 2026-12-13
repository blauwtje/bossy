import fs from 'node:fs';
import path from 'node:path';
import { gitResult, gitText } from '#git';
import { quoteWord } from './shell-quote.mjs';

const CATEGORY_NAMES = ['ui', 'api', 'logic', 'test', 'config', 'docs'];
const CATEGORY_RULES = [
  ['docs', /\.(?:mdx?|txt|rst|adoc)$|(?:^|\/)LICENSE[^/]*$|(?:^|\/)docs\//],
  ['test', /(?:^|\/)(?:tests?|__tests__|e2e|spec)\/|\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(?:^|\/)test_[^/]*\.py$|_test\.(?:py|go)$/],
  ['config', /(?:^|\/)package\.json$|\.lockb?$|-lock\.(?:json|yaml)$|(?:^|\/)go\.sum$|\.config\.[^/]+$|(?:^|\/)tsconfig[^/]*\.json$|^\.github\/|(?:^|\/)\.[^/]*$|\.(?:json|ya?ml|toml|ini)$|(?:^|\/)(?:Dockerfile|Makefile)$/],
  ['api', /(?:^|\/)(?:api|server|handlers|controllers|graphql|trpc|endpoints)\/|(?:^|\/)\+server\.|\.(?:proto|graphql|gql)$|openapi/i],
  ['ui', /\.(?:tsx|jsx|vue|svelte|astro|s?css|sass|less|html)$|(?:^|\/)(?:components|pages|app|views|layouts|routes|ui|styles)\//]
];
const BOUNDARY_RULES = [
  ['auth', /^(?:auth[nz]?|authentication|authorization|login|logout|sessions?|oauth|jwt|tokens?|passwords?|permissions?|rbac|acl)$/],
  ['secrets', /^(?:secrets?|credentials?|env)$/],
  ['stored-format', /^(?:migrations?|schemas?|sql|prisma)$/],
  ['money', /^(?:payments?|billing|stripe|invoices?)$/],
  ['security', /^(?:security|csrf|cors|crypto|sanitize[rs]?)$/],
  ['input', /^(?:inputs?|parsers?|validat(?:e|es|ion|ors?))$/]
];
const PACKAGE_MANAGERS = [
  { lockfiles: ['pnpm-lock.yaml'], run: 'pnpm run', test: 'pnpm test', exec: 'pnpm exec' },
  { lockfiles: ['yarn.lock'], run: 'yarn run', test: 'yarn test', exec: 'yarn' },
  { lockfiles: ['bun.lock', 'bun.lockb'], run: 'bun run', test: 'bun run test', exec: 'bunx' },
  { lockfiles: [], run: 'npm run', test: 'npm test', exec: 'npx' }
];
const WORD_SPLIT = /[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])/;

const TEST_NAME = /\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(?:^|\/)test_[^/]*\.py$|_test\.(?:py|go)$|(?:^|\/)__tests__\//;
const SCAFFOLD_ONLY_TEST = /(?:^|\/)evals\/[^/]+\/hidden\//;
const CODE_FILE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|s?css|sass|less|html|py|go|rs|rb|java|kt|swift|cs|php|c|cc|cpp|h|hpp|sh)$/;
const TYPED_FILE = /\.(?:ts|tsx|mts|cts|vue)$/;
const KNOWN_EXTENSION = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|css|scss|sass|less|json|py)$/;
const LOCKFILE = /\.lockb?$|-lock\.(?:json|yaml)$/;
const FULL_RUN_FILE = /(?:^|\/)(?:package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|tsconfig[^/]*\.json|(?:vitest|jest)\.config\.[^/]+)$/;
const PLAYWRIGHT_CONFIG = /^playwright\.config\.(?:ts|js|mjs|cjs)$/;
const PLAYWRIGHT_PACKAGE = '@playwright/test';
const GENERIC_STEMS = new Set(['index', 'page', 'layout', 'route', 'style', 'styles', 'app', 'main', 'utils', 'server']);
const QUOTED = /(["'`])([^"'`\\\n]{1,200})\1/g;
const PYTHON_IMPORT = /^[ \t]*(?:from[ \t]+(?<dots>\.*)(?<from>[\w.]*)[ \t]+import\b|import[ \t]+(?<plain>[\w.]+))/gm;
const RELATIVE_SPECIFIER = /^\.\.?(?:\/|$)/;
const ALIAS_PREFIX = /^(?:@\/|~\/|\/|#)/;
const MAX_TEXT_BYTES = 1024 * 1024;
const SIMPLIFY_LINES = 40;
const CHECKER_LINES = 40;
const ALL_SPECS_FILE = /^(?:tailwind\.config\..+|globals\.css)$/;
const LAYOUT_FILE = /^\+?layout\./;

const categoryOf = (file) => CATEGORY_RULES.find(([, pattern]) => pattern.test(file))?.[0] ?? 'logic';
const isTestName = (file) => TEST_NAME.test(file) && !SCAFFOLD_ONLY_TEST.test(file);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const unique = (items) => [...new Set(items)];
const quote = (file) => (/^[\w@%+=:,./-]+$/.test(file) ? file : quoteWord(file, false));
const joined = (files) => files.map(quote).join(' ');
const moduleKey = (target) => target.replace(KNOWN_EXTENSION, '').replace(/\/$/, '').replace(/(?:^|\/)index$/, '').replace(/^\.$/, '');
const testStem = (file) => path.posix.parse(file).name.replace(/\.(?:test|spec|e2e)$/, '').replace(/^test_/, '').replace(/_test$/, '');

function readText(file) {
  try {
    return fs.statSync(file).size > MAX_TEXT_BYTES ? '' : fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function countLines(file) {
  try {
    if (!fs.lstatSync(file).isFile()) return 0;
    const bytes = fs.readFileSync(file);
    if (bytes.includes(0)) return 0;
    const text = bytes.toString('utf8');
    return text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  } catch {
    return 0;
  }
}

function gitRecords(root, args) {
  return gitText(root, args).split('\0').filter(Boolean);
}

function diffFiles(root, base) {
  const diff = ['diff', '-M', '--no-ext-diff', '-z'];
  const statuses = gitRecords(root, [...diff, '--name-status', base, '--']);
  const numstat = gitRecords(root, [...diff, '--numstat', base, '--']);
  const counts = new Map();
  for (let index = 0; index < numstat.length; index += 1) {
    const [added, deleted, ...name] = numstat[index].split('\t');
    const isRename = name.join('\t') === '';
    const file = isRename ? numstat[index + 2] : name.join('\t');
    if (isRename) index += 2;
    counts.set(file, { added: Number(added) || 0, deleted: Number(deleted) || 0 });
  }
  const files = [];
  for (let index = 0; index < statuses.length;) {
    const code = statuses[index][0];
    const width = code === 'R' ? 3 : 2;
    const file = statuses[index + width - 1];
    files.push({ path: file, ...(code === 'R' ? { oldPath: statuses[index + 1] } : {}), status: ['A', 'D', 'R'].includes(code) ? code : 'M', ...(counts.get(file) ?? { added: 0, deleted: 0 }) });
    index += width;
  }
  return files;
}

function gather(root, base) {
  const listed = gitRecords(root, ['ls-files', '-z', '-t', '--cached', '--others', '--exclude-standard']).map((record) => ({ tag: record[0], file: record.slice(2) }));
  const untracked = listed.filter(({ tag }) => tag === '?').map(({ file }) => ({ path: file, status: 'A', added: countLines(path.join(root, file)), deleted: 0 }));
  const files = [...diffFiles(root, base), ...untracked]
    .map((file) => ({ ...file, category: categoryOf(file.path) }))
    .sort((left, right) => left.path.localeCompare(right.path));
  return { root, files, listing: new Set(listed.map(({ file }) => file)), texts: new Map(), warnings: [] };
}

function textOfFile(context, file) {
  if (!context.texts.has(file)) context.texts.set(file, readText(path.join(context.root, file)));
  return context.texts.get(file);
}

function referenceOf(specifier, from, imports, isPythonRelative = false) {
  if (typeof imports[specifier] === 'string') return { raw: specifier, isRelative: true, key: moduleKey(path.posix.normalize(imports[specifier])) };
  const isRelative = isPythonRelative || RELATIVE_SPECIFIER.test(specifier);
  const target = isRelative ? path.posix.join(path.posix.dirname(from), specifier) : specifier.replace(ALIAS_PREFIX, '');
  return { raw: specifier, isRelative, key: moduleKey(target) };
}

function referencesIn(file, text, imports) {
  const references = [...text.matchAll(QUOTED)].map((match) => referenceOf(match[2], file, imports));
  if (!file.endsWith('.py')) return references;
  for (const { groups } of text.matchAll(PYTHON_IMPORT)) {
    const dots = groups.dots ?? '';
    const module = (groups.from ?? groups.plain).replaceAll('.', '/');
    if (dots === '') references.push(referenceOf(module, file, {}));
    else references.push(referenceOf(path.posix.join(...Array(dots.length - 1).fill('..'), module), file, {}, true));
  }
  return references;
}

function isReferenceTo(reference, entry) {
  if (reference.isRelative) return reference.key === entry.key;
  if (reference.key === '') return false;
  return reference.key === entry.key || reference.raw === entry.base || (reference.key.includes('/') && entry.key.endsWith(`/${reference.key}`));
}

function referencedEntries(context, file, entries) {
  const references = referencesIn(file, textOfFile(context, file), context.manifest.imports ?? {});
  return entries.filter((entry) => references.some((reference) => isReferenceTo(reference, entry)));
}

function entryOf(file) {
  const base = path.posix.basename(file.path);
  return { ...file, base, key: moduleKey(file.path), stem: path.posix.parse(base).name };
}

function searchHits(context, entries, wantsSpecs) {
  const patterns = new Set(entries.map((entry) => (entry.stem === 'index' ? path.posix.basename(path.posix.dirname(entry.path)) : entry.stem)).filter(Boolean));
  if (wantsSpecs) patterns.add(PLAYWRIGHT_PACKAGE);
  if (entries.length === 0 || patterns.size === 0) return [];
  const result = gitResult(context.root, ['grep', '-I', '-l', '-z', '--untracked', '--exclude-standard', '-F', ...[...patterns].flatMap((pattern) => ['-e', pattern]), '--']);
  return result.status === 0 ? result.stdout.split('\0').filter(Boolean) : [];
}

function playwrightConfig(context) {
  const configs = [...context.listing].filter((file) => PLAYWRIGHT_CONFIG.test(path.posix.basename(file)));
  return configs.find((file) => !file.includes('/')) ?? configs[0] ?? null;
}

function relatedFiles(context, wantsSpecs) {
  const entries = context.files.filter((file) => file.category !== 'docs').flatMap((file) => [entryOf(file), ...(file.oldPath ? [entryOf({ path: file.oldPath, status: 'D', category: categoryOf(file.oldPath) })] : [])]);
  const changed = new Set(context.files.map((file) => file.path));
  const hits = searchHits(context, entries, wantsSpecs && context.config !== null).filter((file) => !LOCKFILE.test(file));
  const fixtures = wantsSpecs && context.config !== null
    ? hits.filter((file) => CODE_FILE.test(file) && !isTestName(file) && !PLAYWRIGHT_CONFIG.test(path.posix.basename(file)) && textOfFile(context, file).includes(PLAYWRIGHT_PACKAGE)).map((file) => entryOf({ path: file }))
    : [];
  const fixtureUsers = searchHits(context, fixtures, false).filter((file) => referencedEntries(context, file, fixtures).length > 0);
  const isSpec = (file) => context.config !== null && !PLAYWRIGHT_CONFIG.test(path.posix.basename(file)) && (textOfFile(context, file).includes(PLAYWRIGHT_PACKAGE) || fixtureUsers.includes(file));
  const tests = new Set(entries.filter((entry) => entry.category === 'test' && entry.status !== 'D' && isTestName(entry.path)).map((entry) => entry.path));
  const callers = new Set();
  for (const file of hits) {
    const category = categoryOf(file);
    if (category === 'docs' || referencedEntries(context, file, entries).length === 0) continue;
    if (isTestName(file)) tests.add(file);
    else if (category !== 'test' && category !== 'config' && !changed.has(file)) callers.add(file);
  }
  const callerEntries = [...callers].map((file) => entryOf({ path: file }));
  for (const file of searchHits(context, callerEntries, false)) {
    if (isTestName(file) && referencedEntries(context, file, callerEntries).length > 0) tests.add(file);
  }
  const stems = new Set(entries.filter((entry) => entry.category !== 'test').map((entry) => entry.stem));
  for (const file of context.listing) {
    if (isTestName(file) && stems.has(testStem(file)) && fs.existsSync(path.join(context.root, file))) tests.add(file);
  }
  const specCandidates = unique([...hits, ...fixtureUsers, ...entries.filter((entry) => entry.category === 'test' && entry.status !== 'D').map((entry) => entry.path)]);
  const specs = specCandidates.filter(isSpec).sort();
  return { tests: [...tests].filter((file) => !specs.includes(file)).sort(), callers: [...callers].sort(), specs };
}

function boundariesOf(files) {
  return files
    .filter((file) => file.category !== 'test' && file.category !== 'docs')
    .flatMap((file) => {
      const words = file.path.split(WORD_SPLIT).map((word) => word.toLowerCase());
      return BOUNDARY_RULES.filter(([, pattern]) => words.some((word) => pattern.test(word))).map(([kind]) => ({ path: file.path, kind }));
    });
}

function readPackage(context) {
  if (!context.listing.has('package.json')) return {};
  try {
    return JSON.parse(textOfFile(context, 'package.json'));
  } catch {
    context.warnings.push('invalid package.json: package.json');
    return {};
  }
}

function jsRunnerOf(manifest) {
  const script = manifest.scripts?.test ?? '';
  const mentions = (name) => script.includes(name) || name in { ...manifest.dependencies, ...manifest.devDependencies };
  if (/\bnode\b/.test(script) && script.includes('--test')) return 'node';
  if (mentions('vitest')) return 'vitest';
  if (mentions('jest')) return 'jest';
  return script !== '' && !script.includes('no test specified') ? 'npm' : null;
}

function nodeTestCommand(script) {
  const step = script.split(/\s*(?:&&|;|\|\|)\s*/).find((part) => /\bnode\b/.test(part) && part.includes('--test')) ?? script;
  return step.split(/\s+/).filter((token) => token !== '' && !token.includes('*')).join(' ');
}

const packageManagerOf = (context) => PACKAGE_MANAGERS.find(({ lockfiles }) => lockfiles.length === 0 || lockfiles.some((lockfile) => context.listing.has(lockfile)));

function jsCommand(runner, { manifest, packageManager: { test, exec } }, related, sources, isFullRun) {
  const fullRuns = { node: test, npm: test, vitest: `${exec} vitest --run`, jest: `${exec} jest` };
  const tests = related.filter((file) => CODE_FILE.test(file));
  const files = runner === 'vitest' || runner === 'jest' ? unique([...sources, ...tests]) : tests;
  if (runner === null) return null;
  if (isFullRun) return fullRuns[runner];
  if (files.length === 0) return null;
  const commands = {
    node: () => `${nodeTestCommand(manifest.scripts.test)} ${joined(tests)}`,
    npm: () => test,
    vitest: () => `${exec} vitest related --run ${joined(files)}`,
    jest: () => `${exec} jest --findRelatedTests ${joined(files)}`
  };
  return commands[runner]();
}

function testsOf(context, related) {
  const { manifest } = context;
  const live = context.files.filter((file) => file.status !== 'D');
  const fullRunFile = context.files.find((file) => FULL_RUN_FILE.test(file.path));
  const jsRunner = jsRunnerOf(manifest);
  const sources = live.filter((file) => !['test', 'config', 'docs'].includes(file.category) && CODE_FILE.test(file.path)).map((file) => file.path);
  const goDirectories = unique(live.filter((file) => file.path.endsWith('.go')).map((file) => path.posix.dirname(file.path))).sort();
  const pythonTests = related.filter((file) => file.endsWith('.py'));
  const found = [
    [jsRunner, jsCommand(jsRunner, context, related, sources, fullRunFile !== undefined)],
    ['pytest', pythonTests.length > 0 ? `pytest ${joined(pythonTests)}` : null],
    ['go', goDirectories.length > 0 ? `go test ${goDirectories.map((directory) => (directory === '.' ? '.' : `./${directory}`)).join(' ')}` : null],
    ['cargo', live.some((file) => file.path.endsWith('.rs')) && context.listing.has('Cargo.toml') ? 'cargo test' : null]
  ].filter(([, command]) => command !== null);
  const isFullRun = found.some(([runner]) => runner === jsRunner) && fullRunFile !== undefined;
  return {
    runner: found[0]?.[0] ?? jsRunner,
    files: related,
    commands: found.map(([, command]) => command),
    reason: isFullRun ? `${fullRunFile.path} changed, so the full test command runs` : null
  };
}

function typecheckOf(context, manifest) {
  if (!context.files.some((file) => file.category !== 'docs' && TYPED_FILE.test(file.path))) return null;
  if (manifest.scripts?.typecheck) return `${context.packageManager.run} typecheck`;
  return context.listing.has('tsconfig.json') ? `${context.packageManager.exec} tsc --noEmit` : null;
}

function routeOf(file) {
  const parts = file.split('/');
  const name = parts.pop();
  const segmentsAfter = (folder) => parts.slice(parts.indexOf(folder) + 1).filter((segment) => !(segment.startsWith('(') && segment.endsWith(')')));
  if (parts.includes('routes') && /^\+(?:page|server|layout)\b/.test(name)) return `/${segmentsAfter('routes').join('/')}`;
  if (parts.includes('app') && /^(?:page|route|layout)\.[^.]+$/.test(name)) return `/${segmentsAfter('app').join('/')}`;
  if (!parts.includes('pages') || name.startsWith('_')) return null;
  const leaf = name.replace(/\.[^.]+$/, '');
  const segments = segmentsAfter('pages');
  if (leaf !== 'index') segments.push(leaf);
  return `/${segments.join('/')}`;
}

function routePattern(route) {
  return route.split('/').filter(Boolean).map((segment) => {
    if (segment.startsWith('[[...')) return '(?:/[^"\'`?#]*)?';
    if (segment.startsWith('[...')) return '/[^"\'`?#]+';
    return segment.startsWith('[') ? '/[^/"\'`?#]+' : `/${escapeRegExp(segment)}`;
  }).join('');
}

function visitsRoute(text, route) {
  if (route === '/') return /goto\(\s*(["'`])\/\1/.test(text);
  return new RegExp(`(["'\`])(?=/)${routePattern(route)}(?:\\1|[?/#])`).test(text);
}

function isSpecFor(context, spec, entries) {
  const text = textOfFile(context, spec);
  if (referencedEntries(context, spec, entries).length > 0) return true;
  return entries.some((entry) => {
    const route = routeOf(entry.path);
    const hasWordStem = entry.stem.length >= 4 && !GENERIC_STEMS.has(entry.stem) && new RegExp(`\\b${escapeRegExp(entry.stem)}\\b`).test(text);
    return hasWordStem || (route !== null && (visitsRoute(text, route) || (route === '/' && LAYOUT_FILE.test(entry.base))));
  });
}

function runsAllSpecs(file) {
  const name = path.posix.basename(file);
  return PLAYWRIGHT_CONFIG.test(name) || ALL_SPECS_FILE.test(name);
}

function e2eOf(context, allSpecs, callers) {
  const config = context.config;
  if (config === null) return { specs: [], command: null, reason: 'no Playwright config' };
  const uiApi = context.files.filter((file) => file.category === 'ui' || file.category === 'api').map(entryOf);
  const changed = new Set(context.files.filter((file) => file.status !== 'D').map((file) => file.path));
  const allSpecsFile = context.files.find((file) => runsAllSpecs(file.path));
  const uiEntries = uiApi.filter((entry) => entry.category === 'ui');
  const callerRoutes = callers.filter((file) => referencedEntries(context, file, uiEntries).length > 0).map(routeOf).filter((route) => route !== null);
  const visitsCaller = (spec) => callerRoutes.some((route) => visitsRoute(textOfFile(context, spec), route));
  const matching = uiApi.length > 0 ? allSpecs.filter((spec) => isSpecFor(context, spec, uiApi) || visitsCaller(spec)) : [];
  const specs = allSpecsFile ? allSpecs : unique([...allSpecs.filter((spec) => changed.has(spec)), ...matching]).sort();
  const flag = config.includes('/') ? ` --config ${quote(config)}` : '';
  const command = specs.length > 0 ? `${context.packageManager.exec} playwright test ${joined(specs)} --reporter=line${flag}` : null;
  if (allSpecsFile) return { specs, command, reason: PLAYWRIGHT_CONFIG.test(path.posix.basename(allSpecsFile.path)) ? 'Playwright config changed, so every spec runs' : `${allSpecsFile.path} changed, so every spec runs` };
  if (specs.length > 0) return { specs, command, reason: `${specs.length} specs changed or cover ${uiApi.length} ui/api files` };
  if (uiApi.length === 0) return { specs, command, reason: 'no ui or api change' };
  return { specs, command, reason: `no spec covers ${uiApi.length} ui/api files: typecheck plus one targeted check` };
}

function simplifyOf(files) {
  const code = files.filter((file) => ['ui', 'api', 'logic'].includes(file.category) && SOURCE_FILE.test(file.path));
  const added = code.reduce((sum, file) => sum + file.added, 0);
  const fresh = code.find((file) => file.status === 'A');
  const reasons = [];
  if (added > SIMPLIFY_LINES) reasons.push(`${added} added code lines`);
  if (fresh) reasons.push(`new code file ${fresh.path}`);
  return reasons.length > 0 ? { run: true, reason: reasons.join(', ') } : { run: false, reason: `${added} added code lines, no new code file` };
}

function checkerOf(files, boundaries, review, callers) {
  const source = files.filter((file) => SOURCE_FILE.test(file.path));
  const added = source.reduce((sum, file) => sum + file.added, 0);
  const deleted = source.reduce((sum, file) => sum + file.deleted, 0);
  const size = `+${added} -${deleted} lines`;
  if (review.level === 'none') return { run: false, level: null, reason: 'docs only' };
  if (boundaries.length > 0) return { run: true, level: 'high', reason: `boundary ${boundaries[0].kind} ${boundaries[0].path}` };
  if (files.every((file) => file.status === 'R' && file.added === 0 && file.deleted === 0)) {
    return callers.length === 0 ? { run: false, level: null, reason: 'renames only' } : { run: true, level: review.level, reason: 'renames with callers' };
  }
  if (added <= CHECKER_LINES && deleted <= CHECKER_LINES) return { run: false, level: null, reason: size };
  return { run: true, level: review.level, reason: size };
}

export function scopeOf(root, base) {
  const context = gather(root, base);
  context.config = playwrightConfig(context);
  context.manifest = readPackage(context);
  context.packageManager = packageManagerOf(context);
  const { files } = context;
  const wantsSpecs = files.some((file) => file.category === 'ui' || file.category === 'api' || file.category === 'test' || runsAllSpecs(file.path));
  const related = relatedFiles(context, wantsSpecs);
  const tests = testsOf(context, related.tests);
  const typecheck = typecheckOf(context, context.manifest);
  const e2e = e2eOf(context, related.specs, related.callers);
  const reviewFiles = files.filter((file) => file.category !== 'docs').map((file) => file.path);
  const boundaries = boundariesOf(files);
  const isDocsOnly = reviewFiles.length === 0;
  const review = { level: isDocsOnly ? 'none' : boundaries.length > 0 ? 'high' : 'medium', files: reviewFiles };
  return {
    base,
    files: files.map(({ path: file, status, category, added, deleted }) => ({ path: file, status, category, added, deleted })),
    categories: Object.fromEntries(CATEGORY_NAMES.map((name) => [name, files.filter((file) => file.category === name).map((file) => file.path)])),
    boundaries,
    callers: related.callers,
    tests,
    typecheck,
    e2e,
    verify: isDocsOnly ? [] : [...(typecheck ? [typecheck] : []), ...tests.commands, ...(e2e.command ? [e2e.command] : [])],
    review,
    checker: checkerOf(files, boundaries, review, related.callers),
    simplify: simplifyOf(files),
    warnings: context.warnings
  };
}

export function textOf(scope) {
  const counts = CATEGORY_NAMES.filter((name) => scope.categories[name].length > 0).map((name) => `${name} ${scope.categories[name].length}`);
  const boundaries = scope.boundaries.map(({ path: file, kind }) => `${kind} ${file}`);
  const callers = scope.callers.length > 0 ? `; callers ${scope.callers.join(' ')}` : '';
  const specs = scope.e2e.specs.length > 0 ? ` ${scope.e2e.specs.join(' ')}` : '';
  return [
    `base ${scope.base}: ${scope.files.length} files${counts.length > 0 ? ` (${counts.join(', ')})` : ''}`,
    `boundaries: ${boundaries.length > 0 ? boundaries.join(', ') : 'none'}`,
    ...(scope.verify.length > 0 ? scope.verify.map((command) => `verify: ${command}`) : ['verify: none']),
    ...(scope.tests.reason ? [`tests: ${scope.tests.reason}`] : []),
    `e2e: ${scope.e2e.specs.length} specs${specs} (${scope.e2e.reason})`,
    `review: ${scope.review.level}${scope.review.files.length > 0 ? ` ${scope.review.files.join(' ')}` : ''}${callers}`,
    `checker: ${scope.checker.run ? `run ${scope.checker.level}` : 'skip'} (${scope.checker.reason})`,
    `simplify: ${scope.simplify.run ? 'yes' : 'no'} (${scope.simplify.reason})`,
    ...scope.warnings.map((warning) => `warning: ${warning}`),
    ''
  ].join('\n');
}
