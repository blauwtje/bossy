import fs from 'node:fs';
import path from 'node:path';
import { gitResult } from '#git';
import { categoryOf, CODE_FILE, isPlaywrightConfig, isTestName, LOCKFILE } from './file-classes.mjs';
import { unique } from './words.mjs';

const KNOWN_EXTENSION = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|css|scss|sass|less|json|py)$/;
const PLAYWRIGHT_PACKAGE = '@playwright/test';
const QUOTED = /(["'`])([^"'`\\\n]{1,200})\1/g;
const PYTHON_IMPORT = /^[ \t]*(?:from[ \t]+(?<dots>\.*)(?<from>[\w.]*)[ \t]+import\b|import[ \t]+(?<plain>[\w.]+))/gm;
const RELATIVE_SPECIFIER = /^\.\.?(?:\/|$)/;
const ALIAS_PREFIX = /^(?:@\/|~\/|\/|#)/;
const moduleKey = (target) => target.replace(KNOWN_EXTENSION, '').replace(/\/$/, '').replace(/(?:^|\/)index$/, '').replace(/^\.$/, '');
const testStem = (file) => path.posix.parse(file).name.replace(/\.(?:test|spec|e2e)$/, '').replace(/^test_/, '').replace(/_test$/, '');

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

export function referencedEntries(checkout, file, entries) {
  const references = referencesIn(file, checkout.textOf(file), checkout.manifest.imports ?? {});
  return entries.filter((entry) => references.some((reference) => isReferenceTo(reference, entry)));
}

export function entryOf(file) {
  const base = path.posix.basename(file.path);
  return { ...file, base, key: moduleKey(file.path), stem: path.posix.parse(base).name };
}

function searchHits(checkout, entries, words = []) {
  const stems = entries.map((entry) => (entry.stem === 'index' ? path.posix.basename(path.posix.dirname(entry.path)) : entry.stem)).filter(Boolean);
  const patterns = unique([...stems, ...words]);
  if (entries.length === 0 || patterns.length === 0) return [];
  const result = gitResult(checkout.root, ['grep', '-I', '-l', '-z', '--untracked', '--exclude-standard', '-F', ...patterns.flatMap((pattern) => ['-e', pattern]), '--']);
  return result.status === 0 ? result.stdout.split('\0').filter((file) => checkout.listing.has(file)) : [];
}

function changedEntries(files) {
  const oldName = (file) => (file.oldPath ? [entryOf({ path: file.oldPath, status: 'D', category: categoryOf(file.oldPath) })] : []);
  return files.filter((file) => file.category !== 'docs').flatMap((file) => [entryOf(file), ...oldName(file)]);
}

function importersOf(checkout, paths) {
  const entries = paths.map((file) => entryOf({ path: file }));
  return searchHits(checkout, entries).filter((file) => referencedEntries(checkout, file, entries).length > 0);
}

const isPlaywrightFixture = (checkout, file) => CODE_FILE.test(file) && !isTestName(file) && !isPlaywrightConfig(file) && checkout.textOf(file).includes(PLAYWRIGHT_PACKAGE);

function testsNamedAfter(checkout, entries) {
  const stems = new Set(entries.filter((entry) => entry.category !== 'test').map((entry) => entry.stem));
  return [...checkout.listing].filter((file) => isTestName(file) && stems.has(testStem(file)) && fs.existsSync(path.join(checkout.root, file)));
}

export function relatedFiles(checkout, wantsSpecs) {
  const entries = changedEntries(checkout.files);
  const changed = new Set(checkout.files.map((file) => file.path));
  const changedTests = entries.filter((entry) => entry.category === 'test' && entry.status !== 'D').map((entry) => entry.path);
  const findsSpecs = wantsSpecs && checkout.config !== null;
  const hits = searchHits(checkout, entries, findsSpecs ? [PLAYWRIGHT_PACKAGE] : []).filter((file) => !LOCKFILE.test(file));
  const fixtureUsers = findsSpecs ? importersOf(checkout, hits.filter((file) => isPlaywrightFixture(checkout, file))) : [];
  const isSpec = (file) => checkout.config !== null && !isPlaywrightConfig(file) && (checkout.textOf(file).includes(PLAYWRIGHT_PACKAGE) || fixtureUsers.includes(file));
  const specs = unique([...hits, ...fixtureUsers, ...changedTests]).filter(isSpec).sort();
  const importers = hits.filter((file) => categoryOf(file) !== 'docs' && referencedEntries(checkout, file, entries).length > 0);
  const callers = importers.filter((file) => !isTestName(file) && !['test', 'config'].includes(categoryOf(file)) && !changed.has(file)).sort();
  const tests = unique([...changedTests, ...importers, ...importersOf(checkout, callers)].filter(isTestName).concat(testsNamedAfter(checkout, entries)));
  return { tests: tests.filter((file) => !specs.includes(file)).sort(), callers, specs };
}
