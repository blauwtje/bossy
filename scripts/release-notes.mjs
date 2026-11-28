import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { git, gitText } from '#git';
import { releaseHeading, sectionBody } from './lib/changelog.mjs';

const SECTIONS = [
  ['Highlights', 'Highlights'],
  ['Added', 'New'],
  ['Changed', 'Improved'],
  ['Fixed', 'Fixed'],
  ['Removed', 'Removed']
];
const SQUASH_SUBJECT = /\(#(\d+)\)$/;
const PULL_REQUEST_MERGE = /^Merge pull request #(\d+) from /;
const BRANCH_MERGE = /^Merge branch '([^']+)'/;
const root = path.resolve(import.meta.dirname, '..');
const plugin = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin/plugin.json'), 'utf8'));
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = process.argv[2] ?? plugin.version;

const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const heading = releaseHeading(changelog, version);
if (heading === undefined) {
  console.error(`CHANGELOG.md has no "## ${version} - <date>" section; run npm run bump first`);
  process.exit(1);
}

const tag = `v${version}`;
const reference = git(root, ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]).status === 0 ? tag : 'HEAD';
const described = git(root, ['describe', '--tags', '--abbrev=0', '--match', 'v*', `${reference}^`]);
const previous = described.status === 0 ? described.stdout.trim() : undefined;
const range = previous === undefined ? reference : `${previous}..${reference}`;
const repositoryUrl = String(packageJson.repository).replace(/\.git$/, '');

const mainLine = new Set(gitText(root, ['rev-list', '--first-parent', range]).split('\n'));

function mergesBringing(sha) {
  const merges = [];
  for (const line of gitText(root, ['log', '--merges', '--ancestry-path', '--format=%H%x09%P%x09%s', `${sha}..${reference}`]).split('\n')) {
    if (line === '') continue;
    const [hash, parents, subject] = line.split('\t');
    const firstParent = parents.split(' ')[0];
    if (git(root, ['merge-base', '--is-ancestor', sha, firstParent]).status !== 0) merges.push({ hash, subject });
  }
  return merges.filter((merge) => mainLine.has(merge.hash)).concat(merges.filter((merge) => !mainLine.has(merge.hash)));
}

function mergeSource(sha) {
  const merges = mergesBringing(sha);
  const pull = merges.map((merge) => merge.subject.match(PULL_REQUEST_MERGE)).find(Boolean);
  if (pull) return `#${pull[1]}`;
  const branch = merges.map((merge) => merge.subject.match(BRANCH_MERGE)).find(Boolean);
  return branch ? `branch \`${branch[1]}\`` : undefined;
}

function source(line) {
  const added = gitText(root, ['log', '--reverse', '--format=%H%x09%h%x09%s', `-S${line}`, range, '--', 'CHANGELOG.md']).split('\n')[0];
  if (!added) return undefined;
  const [sha, short, subject] = added.split('\t');
  const squash = subject.match(SQUASH_SUBJECT);
  if (squash) return `#${squash[1]}`;
  return mergeSource(sha) ?? `[\`${short}\`](${repositoryUrl}/commit/${sha})`;
}

function attributed(text) {
  return text.split('\n').map((line) => {
    if (!line.startsWith('- ')) return line;
    const origin = source(line.trimEnd());
    return origin === undefined ? line : `${line.trimEnd()} (${origin})`;
  }).join('\n');
}

const body = sectionBody(changelog, heading);
const subsections = new Map();
for (const block of body.split(/^(?=### )/m)) {
  const match = block.match(/^### (.+)\n([\s\S]*)$/);
  if (match) subsections.set(match[1].trim(), match[2].trim());
}

const titles = new Map(SECTIONS);
const known = SECTIONS.map(([name]) => name).filter((name) => subsections.has(name));
const unknown = [...subsections.keys()].filter((name) => !titles.has(name));
const parts = [...known, ...unknown].map((name) => `## ${titles.get(name) ?? name}\n\n${attributed(subsections.get(name))}`);
if (subsections.size === 0) parts.push(attributed(body));

if (previous !== undefined) {
  parts.push(`Full diff: [${previous}...${tag}](${repositoryUrl}/compare/${previous}...${tag})`);
}

console.log(parts.join('\n\n'));
