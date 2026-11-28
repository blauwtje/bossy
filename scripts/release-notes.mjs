import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { gitResult, gitText } from '#git';
import { CHANGELOG_FILE, findReleaseHeading, releaseHeadingText, sectionBody } from './lib/changelog.mjs';
import { PACKAGE_FILE, PLUGIN_FILE, readJson, ROOT } from './lib/root.mjs';

const SECTIONS = new Map([['Highlights', 'Highlights'], ['Added', 'New'], ['Changed', 'Improved'], ['Fixed', 'Fixed'], ['Removed', 'Removed']]);

const SQUASH_SUBJECT = /\(#(\d+)\)$/;
const PULL_REQUEST_MERGE = /^Merge pull request #(\d+) from /;
const BRANCH_MERGE = /^Merge branch '([^']+)'/;
const packageJson = readJson(ROOT, PACKAGE_FILE);
const version = process.argv[2] ?? readJson(ROOT, PLUGIN_FILE).version;

const changelog = fs.readFileSync(path.join(ROOT, CHANGELOG_FILE), 'utf8');
const heading = findReleaseHeading(changelog, version);
if (heading === undefined) {
  console.error(`${CHANGELOG_FILE} has no "${releaseHeadingText(version, '<date>')}" section; run npm run bump first`);
  process.exit(1);
}

const tag = `v${version}`;
const reference = gitResult(ROOT, ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]).status === 0 ? tag : 'HEAD';
const described = gitResult(ROOT, ['describe', '--tags', '--abbrev=0', '--match', 'v*', `${reference}^`]);
const previous = described.status === 0 ? described.stdout.trim() : undefined;
const range = previous === undefined ? reference : `${previous}..${reference}`;
const repositoryUrl = String(packageJson.repository).replace(/\.git$/, '');

const firstParentShas = new Set(gitText(ROOT, ['rev-list', '--first-parent', range]).split('\n'));

function mergesBringing(sha) {
  const merges = [];
  for (const line of gitText(ROOT, ['log', '--merges', '--ancestry-path', '--format=%H%x09%P%x09%s', `${sha}..${reference}`]).split('\n')) {
    if (line === '') continue;
    const [hash, parents, subject] = line.split('\t');
    const firstParent = parents.split(' ')[0];
    if (gitResult(ROOT, ['merge-base', '--is-ancestor', sha, firstParent]).status !== 0) merges.push({ hash, subject });
  }
  return merges.filter((merge) => firstParentShas.has(merge.hash)).concat(merges.filter((merge) => !firstParentShas.has(merge.hash)));
}

function mergeSource(sha) {
  const merges = mergesBringing(sha);
  const pullRequestMerge = merges.map((merge) => merge.subject.match(PULL_REQUEST_MERGE)).find(Boolean);
  if (pullRequestMerge) return `#${pullRequestMerge[1]}`;
  const branchMerge = merges.map((merge) => merge.subject.match(BRANCH_MERGE)).find(Boolean);
  return branchMerge ? `branch \`${branchMerge[1]}\`` : undefined;
}

function changelogLineSource(line) {
  const addingCommit = gitText(ROOT, ['log', '--reverse', '--format=%H%x09%h%x09%s', `-S${line}`, range, '--', CHANGELOG_FILE]).split('\n')[0];
  if (!addingCommit) return undefined;
  const [sha, short, subject] = addingCommit.split('\t');
  const squash = subject.match(SQUASH_SUBJECT);
  if (squash) return `#${squash[1]}`;
  return mergeSource(sha) ?? `[\`${short}\`](${repositoryUrl}/commit/${sha})`;
}

function attributed(text) {
  return text.split('\n').map((line) => {
    if (!line.startsWith('- ')) return line;
    const origin = changelogLineSource(line.trimEnd());
    return origin === undefined ? line : `${line.trimEnd()} (${origin})`;
  }).join('\n');
}

const body = sectionBody(changelog, heading);
const subsections = new Map();
for (const block of body.split(/^(?=### )/m)) {
  const match = block.match(/^### (.+)\n([\s\S]*)$/);
  if (match) subsections.set(match[1].trim(), match[2].trim());
}

const known = [...SECTIONS.keys()].filter((name) => subsections.has(name));
const unknown = [...subsections.keys()].filter((name) => !SECTIONS.has(name));
const parts = [...known, ...unknown].map((name) => `## ${SECTIONS.get(name) ?? name}\n\n${attributed(subsections.get(name))}`);
if (subsections.size === 0) parts.push(attributed(body));

if (previous !== undefined) {
  parts.push(`Full diff: [${previous}...${tag}](${repositoryUrl}/compare/${previous}...${tag})`);
}

console.log(parts.join('\n\n'));
