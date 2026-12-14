import fs from 'node:fs';
import path from 'node:path';

const MIN_DUPLICATE_CHARS = 60;
const TOP_COUNT = 5;
export const estimate = (chars) => Math.ceil(chars / 4);
const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);

function listFiles(directory, pick) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).sort().flatMap((entry) => pick(path.join(directory, entry), entry));
}

export function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---(\n|$)/.exec(text);
  if (!match) return {};
  const fields = {};
  let key = null;
  for (const line of match[1].split('\n')) {
    const field = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (field) {
      key = field[1];
      fields[key] = field[2];
    } else if (key) {
      fields[key] += ' ' + line.trim();
    }
  }
  return fields;
}

export const unquoted = (value = '') => value.replace(/^[>|][-+]?\s*/, '').replace(/^(["'])(.*)\1$/, '$2').trim();

function pluginRoots(home, cwd) {
  const text = readText(path.join(home, '.claude/plugins/installed_plugins.json'));
  if (text === null) return [];
  try {
    const entries = Object.values(JSON.parse(text).plugins ?? {}).flat();
    const active = entries.filter((entry) => entry?.scope === 'user' || entry?.projectPath === cwd);
    const installPaths = active.map((entry) => entry.installPath).filter((installPath) => typeof installPath === 'string');
    return [...new Set(installPaths)];
  } catch {
    return [];
  }
}

function alwaysLoadedFiles(home, cwd) {
  const rules = listFiles(path.join(home, '.claude/rules'), (file) => (file.endsWith('.md') ? [file] : []));
  const candidates = [path.join(home, '.claude/CLAUDE.md'), ...rules, path.join(cwd, 'CLAUDE.md'), path.join(cwd, '.claude/CLAUDE.md'), path.join(cwd, 'CLAUDE.local.md')];
  const seen = new Set();
  return candidates.flatMap((file) => {
    const text = readText(file);
    if (text === null || 'paths' in frontmatter(text) || seen.has(fs.realpathSync(file))) return [];
    seen.add(fs.realpathSync(file));
    return [{ file, text }];
  });
}

function skillEntries(home, cwd) {
  const roots = [path.join(home, '.claude/skills'), ...pluginRoots(home, cwd).map((root) => path.join(root, 'skills'))];
  return roots.flatMap((root) => listFiles(root, (directory) => {
    const file = path.join(directory, 'SKILL.md');
    const text = readText(file);
    if (text === null) return [];
    const fields = frontmatter(text);
    return [{ file, name: unquoted(fields.name), description: unquoted(fields.description) }];
  }));
}

function paragraphDuplicates(files, label) {
  const owners = new Map();
  for (const { file, text } of files) {
    const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim());
    for (const paragraph of new Set(paragraphs)) {
      if (paragraph.length < MIN_DUPLICATE_CHARS) continue;
      owners.set(paragraph, [...(owners.get(paragraph) ?? []), label(file)]);
    }
  }
  return [...owners].filter(([, names]) => names.length > 1).map(([paragraph, names]) => 'dup: ' + paragraph.slice(0, MIN_DUPLICATE_CHARS) + '… in ' + names.join(', '));
}

function skillDuplicates(skills, label) {
  const lines = [];
  for (const [field, text] of [['name', (skill) => skill.name], ['description', (skill) => skill.description]]) {
    const groups = new Map();
    for (const skill of skills) groups.set(text(skill), [...(groups.get(text(skill)) ?? []), label(skill.file)]);
    for (const [value, names] of groups) {
      if (value !== '' && names.length > 1) lines.push('dup: skill ' + (field === 'name' ? '"' + value + '"' : 'description "' + value + '"') + ' in ' + names.join(', '));
    }
  }
  return lines;
}

function weigh({ home, cwd }) {
  const label = (file) => (file.startsWith(home + path.sep) ? '~' + file.slice(home.length) : file.startsWith(cwd + path.sep) ? path.relative(cwd, file) : file);
  const files = alwaysLoadedFiles(home, cwd);
  const skills = skillEntries(home, cwd);
  const items = [
    ...files.map(({ file, text }) => ({ name: label(file), tokens: estimate(text.length) })),
    ...skills.map((skill) => ({ name: 'skill ' + (skill.name || label(skill.file)), tokens: estimate(skill.name.length + skill.description.length) }))
  ];
  const total = items.reduce((sum, item) => sum + item.tokens, 0);
  return { label, files, skills, items, total };
}

export function contextSummary({ home, cwd }) {
  const { skills, total } = weigh({ home, cwd });
  const places = new Map();
  for (const { name } of skills) if (name !== '') places.set(name, (places.get(name) ?? 0) + 1);
  const doubles = [...places.values()].filter((count) => count > 1).length;
  const size = total >= 1000 ? (total / 1000).toFixed(1) + 'K' : String(total);
  return '~' + size + ' tokens always loaded' + (doubles > 0 ? ' · ' + doubles + ' skills double' : '');
}

export function contextWeightLines({ home, cwd }) {
  const { label, files, skills, items, total } = weigh({ home, cwd });
  const heaviest = [...items].sort((a, b) => b.tokens - a.tokens).slice(0, TOP_COUNT);
  return [
    'Context weight (est. tokens, chars / 4):',
    ...paragraphDuplicates(files, label),
    ...skillDuplicates(skills, label),
    ...heaviest.map((item, index) => index + 1 + '. ' + item.name + ': ' + item.tokens + ' est. tokens'),
    'Total: ' + total + ' est. tokens (' + files.length + ' files, ' + skills.length + ' skills)',
    'MCP tool schemas cannot be measured offline.'
  ];
}
