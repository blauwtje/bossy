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

  function walk(directory, predicate, enter = () => true) {
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) return enter(full) ? walk(full, predicate, enter) : [];
      return entry.isFile() && predicate(full) ? [full] : [];
    }).sort();
  }

  const relative = (target) => posixRelative(absoluteRoot, target);
  const join = (...segments) => path.join(absoluteRoot, ...segments);
  const markdownIn = (folder) => walk(join(folder), (full) => full.endsWith('.md'));

  function listedFiles(keep) {
    const listing = gitResult(absoluteRoot, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
    if (listing.status !== 0) {
      return walk(absoluteRoot, (file) => keep(relative(file)) && isVisible(relative(file)), (directory) => isVisible(relative(directory)));
    }
    return listing.stdout.split('\0')
      .filter((entry) => keep(entry) && isVisible(entry))
      .map((entry) => join(entry))
      .filter(isFile);
  }

  return {
    root: absoluteRoot,
    skillsRoot,
    walk,
    relative,
    join,
    markdownIn,
    listedFiles,
    skillNames: () => (fs.existsSync(skillsRoot)
      ? fs.readdirSync(skillsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
      : []),
    everySkillFile: () => walk(skillsRoot, (full) => path.basename(full) === 'SKILL.md'
      && path.dirname(path.dirname(full)) === skillsRoot),
    pluginMarkdownFiles: () => PLUGIN_MARKDOWN_FOLDERS.flatMap(markdownIn),
    lines: readLines,
    text: (file) => fs.readFileSync(file, 'utf8')
  };
}
