import { assertNoProblems, prefixErrors } from '../lib/report.mjs';
import { markdownTargets, resolveMarkdownTarget } from '../lib/markdown.mjs';
import { isFile } from '../lib/repository.mjs';
import { README_FILE } from '../lib/root.mjs';

const DOC_FILES = [README_FILE, 'CONTRIBUTING.md', 'BASE.md'];

function unresolvedTargets(file, repository, bases) {
  const unresolved = markdownTargets(repository.text(file)).filter((target) => {
    const resolved = bases.map((base) => resolveMarkdownTarget(base, target));
    return !resolved.includes(null) && !resolved.some(isFile);
  });
  return prefixErrors(repository.relative(file), unresolved.map((target) => `'${target}' does not resolve`));
}

function docFiles(repository) {
  return DOC_FILES.map((file) => repository.join(file)).filter(isFile);
}

export function checkMarkdownReferences(report, repository) {
  const pluginFiles = repository.pluginMarkdownFiles();
  const docs = docFiles(repository);
  const errors = [
    ...pluginFiles.flatMap((file) => unresolvedTargets(file, repository, [file])),
    ...docs.flatMap((file) => unresolvedTargets(file, repository, [file, repository.join(README_FILE)]))
  ];
  assertNoProblems(report, errors, pluginFiles.length + docs.length, 'Markdown references', 'all local Markdown references resolve');
}
