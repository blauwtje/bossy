import { gitResult, gitText } from '#git';
import { CHANGELOG_FILE } from './changelog.mjs';

const SECTIONS = new Map([['Highlights', 'Highlights'], ['Added', 'New'], ['Changed', 'Improved'], ['Fixed', 'Fixed'], ['Removed', 'Removed']]);
const SQUASH_SUBJECT = /\(#(\d+)\)$/;
const PULL_REQUEST_MERGE = /^Merge pull request #(\d+) from /;
const BRANCH_MERGE = /^Merge branch '([^']+)'/;

export const hasTag = (root, tag) => gitResult(root, ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]).status === 0;

function commitRange(root, tag) {
  const reference = hasTag(root, tag) ? tag : 'HEAD';
  const described = gitResult(root, ['describe', '--tags', '--abbrev=0', '--match', 'v*', `${reference}^`]);
  const previous = described.status === 0 ? described.stdout.trim() : undefined;
  return { reference, previous, range: previous === undefined ? reference : `${previous}..${reference}` };
}

function mergesBringing(root, reference, firstParents, sha) {
  const merges = gitText(root, ['log', '--merges', '--ancestry-path', '--format=%H%x09%P%x09%s', `${sha}..${reference}`]).split('\n').filter(Boolean).map((line) => {
    const [hash, parents, subject] = line.split('\t');
    return { hash, firstParent: parents.split(' ')[0], subject };
  }).filter(({ firstParent }) => gitResult(root, ['merge-base', '--is-ancestor', sha, firstParent]).status !== 0);
  return [...merges.filter(({ hash }) => firstParents.has(hash)), ...merges.filter(({ hash }) => !firstParents.has(hash))];
}

function mergeSource(merges) {
  const captured = (pattern) => merges.map(({ subject }) => subject.match(pattern)).find(Boolean)?.[1];
  const [pullRequest, branch] = [captured(PULL_REQUEST_MERGE), captured(BRANCH_MERGE)];
  if (pullRequest) return `#${pullRequest}`;
  return branch && `branch \`${branch}\``;
}

function lineSources(root, { reference, range }, repositoryUrl) {
  const firstParents = new Set(gitText(root, ['rev-list', '--first-parent', range]).split('\n'));
  return (line) => {
    const addingCommit = gitText(root, ['log', '--reverse', '--format=%H%x09%h%x09%s', `-S${line}`, range, '--', CHANGELOG_FILE]).split('\n')[0];
    if (!addingCommit) return undefined;
    const [sha, short, subject] = addingCommit.split('\t');
    const squash = subject.match(SQUASH_SUBJECT);
    if (squash) return `#${squash[1]}`;
    return mergeSource(mergesBringing(root, reference, firstParents, sha)) ?? `[\`${short}\`](${repositoryUrl}/commit/${sha})`;
  };
}

function attributed(text, sourceOf) {
  return text.split('\n').map((line) => {
    const origin = line.startsWith('- ') ? sourceOf(line.trimEnd()) : undefined;
    return origin === undefined ? line : `${line.trimEnd()} (${origin})`;
  }).join('\n');
}

function subsectionsOf(body) {
  const matches = body.split(/^(?=### )/m).map((block) => block.match(/^### (.+)\n([\s\S]*)$/)).filter(Boolean);
  const subsections = new Map(matches.map(([, name, text]) => [name.trim(), text.trim()]));
  const known = [...SECTIONS.keys()].filter((name) => subsections.has(name));
  const unknown = [...subsections.keys()].filter((name) => !SECTIONS.has(name));
  return [...known, ...unknown].map((name) => ({ title: SECTIONS.get(name) ?? name, text: subsections.get(name) }));
}

export function releaseNotes(root, version, body, repositoryUrl) {
  const tag = `v${version}`;
  const commits = commitRange(root, tag);
  const sourceOf = lineSources(root, commits, repositoryUrl);
  const subsections = subsectionsOf(body);
  const parts = subsections.map(({ title, text }) => `## ${title}\n\n${attributed(text, sourceOf)}`);
  if (subsections.length === 0) parts.push(attributed(body, sourceOf));
  if (commits.previous !== undefined) parts.push(`Full diff: [${commits.previous}...${tag}](${repositoryUrl}/compare/${commits.previous}...${tag})`);
  return [...parts, 'Update: claude plugin marketplace update blauwtje, then claude plugin update bossy@blauwtje.'].join('\n\n');
}
