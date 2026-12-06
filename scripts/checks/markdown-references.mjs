import path from 'node:path';
import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { isFile } from '../lib/repository.mjs';
import { README_FILE } from '../lib/root.mjs';

const TARGET_PATTERNS = [
  /\[[^\]]*\]\((?<target>[^)]+\.md(?:#[^)]*)?)\)/g,
  /`(?<target>[^`\r\n]+\.md)`/g,
  /^\[[^\]]+\]:\s*(?<target>\S+\.md(?:#\S+)?)\s*$/gm
];

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HARNESS_ROOT_FILES = ['AGENTS.md', 'CLAUDE.md'];

function markdownTargets(text) {
  const seen = new Map();
  const targets = TARGET_PATTERNS.flatMap((pattern) => {
    return [...text.matchAll(pattern)].map((match) => match.groups.target.trim());
  });
  for (const target of targets) {
    const key = target.toLowerCase();
    if (!seen.has(key)) seen.set(key, target);
  }
  return [...seen.values()];
}

function resolveMarkdownTarget(file, target) {
  const withoutFragment = target.split('#')[0];
  if (withoutFragment.trim() === ''
    || SCHEME.test(withoutFragment)
    || /[<>]/.test(withoutFragment)
    || /[*?]/.test(withoutFragment)
    || withoutFragment.includes('$')
    || HARNESS_ROOT_FILES.some((name) => name.toLowerCase() === withoutFragment.toLowerCase())) {
    return null;
  }
  return path.resolve(path.dirname(file), withoutFragment);
}

const DOC_FILES = [README_FILE, 'CONTRIBUTING.md', 'rules/BASE.md', 'rules/CODE.md'];

function unresolvedTargets(file, repository, bases) {
  const unresolved = markdownTargets(repository.text(file)).filter((target) => {
    if (target.startsWith('~/')) return false;
    const resolved = bases.map((base) => resolveMarkdownTarget(base, target));
    return !resolved.includes(null) && !resolved.some(isFile);
  });
  return prefixErrors(repository.relative(file), unresolved.map((target) => `'${target}' does not resolve`));
}

export function checkMarkdownReferences(report, repository) {
  const pluginFiles = repository.pluginMarkdownFiles();
  const docs = DOC_FILES.map((file) => repository.join(file)).filter(isFile);
  const errors = [
    ...pluginFiles.flatMap((file) => unresolvedTargets(file, repository, [file])),
    ...docs.flatMap((file) => unresolvedTargets(file, repository, [file, repository.join(README_FILE)]))
  ];
  assertNoProblems(report, errors, pluginFiles.length + docs.length, 'Markdown references', 'all local Markdown references resolve');
}
