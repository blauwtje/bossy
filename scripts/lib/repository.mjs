import fs from 'node:fs';
import path from 'node:path';
import { gitResult } from '#git';

export function isFile(target) {
  return fs.existsSync(target) && fs.statSync(target).isFile();
}

export const isModule = (file) => file.endsWith('.mjs');

const PLUGIN_MARKDOWN_FOLDERS = ['skills', 'agents', 'output-styles'];

export const posixRelative = (from, to) => path.relative(from, path.resolve(to)).split(path.sep).join('/');

const isVisible = (relativePath) => relativePath.split('/').every((part) => !part.startsWith('.'));

function readLines(file) {
  const split = fs.readFileSync(file, 'utf8').split('\n');
  if (split[split.length - 1] === '') split.pop();
  return split;
}

export function createRepository(root) {
  const absoluteRoot = path.resolve(root);
  const skillsRoot = path.join(absoluteRoot, 'skills');

  function filesOnDisk(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) return entry.name.startsWith('.') ? [] : filesOnDisk(full);
      return entry.isFile() ? [full] : [];
    });
  }

  let listedRepositoryFiles;

  function repositoryFiles() {
    if (listedRepositoryFiles) return listedRepositoryFiles;
    const listing = gitResult(absoluteRoot, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
    listedRepositoryFiles = listing.status !== 0
      ? filesOnDisk(absoluteRoot)
      : listing.stdout.split('\0').filter(Boolean).map((entry) => path.join(absoluteRoot, entry)).filter(isFile);
    return listedRepositoryFiles;
  }

  const relative = (target) => posixRelative(absoluteRoot, target);
  const join = (...segments) => path.join(absoluteRoot, ...segments);

  function walk(directory, predicate) {
    const prefix = path.resolve(directory) + path.sep;
    return repositoryFiles().filter((file) => file.startsWith(prefix) && predicate(file)).sort();
  }

  const markdownIn = (folder) => walk(join(folder), (full) => full.endsWith('.md'));

  const listedFiles = (keep) => repositoryFiles()
    .filter((file) => keep(relative(file)) && isVisible(relative(file)))
    .sort();

  function skillNames() {
    const names = walk(skillsRoot, () => true).map((file) => path.relative(skillsRoot, file).split(path.sep))
      .filter((parts) => parts.length > 1).map(([name]) => name);
    return [...new Set(names)].sort();
  }

  return {
    root: absoluteRoot,
    skillsRoot,
    walk,
    relative,
    join,
    markdownIn,
    listedFiles,
    skillNames,
    skillFile: (name) => path.join(skillsRoot, name, 'SKILL.md'),
    everySkillFile: () => walk(skillsRoot, (full) => path.basename(full) === 'SKILL.md'
      && path.dirname(path.dirname(full)) === skillsRoot),
    pluginMarkdownFiles: () => PLUGIN_MARKDOWN_FOLDERS.flatMap(markdownIn),
    lines: readLines,
    text: (file) => fs.readFileSync(file, 'utf8')
  };
}
