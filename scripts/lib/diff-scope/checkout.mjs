import fs from 'node:fs';
import path from 'node:path';
import { gitRecords } from '#git';
import { categoryOf, isPlaywrightConfig } from './file-classes.mjs';

const PACKAGE_MANAGERS = [
  { lockfiles: ['pnpm-lock.yaml'], run: 'pnpm run', test: 'pnpm test', exec: 'pnpm exec' },
  { lockfiles: ['yarn.lock'], run: 'yarn run', test: 'yarn test', exec: 'yarn' },
  { lockfiles: ['bun.lock', 'bun.lockb'], run: 'bun run', test: 'bun run test', exec: 'bunx' },
  { lockfiles: [], run: 'npm run', test: 'npm test', exec: 'npx' }
];

const MAX_TEXT_BYTES = 1024 * 1024;

function readText(file) {
  try {
    return fs.statSync(file).size > MAX_TEXT_BYTES ? '' : fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function cachedReader(root) {
  const texts = new Map();
  return (file) => {
    if (!texts.has(file)) texts.set(file, readText(path.join(root, file)));
    return texts.get(file);
  };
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

function manifestOf(listing, textOf) {
  if (!listing.has('package.json')) return { manifest: {}, warnings: [] };
  try {
    return { manifest: JSON.parse(textOf('package.json')), warnings: [] };
  } catch {
    return { manifest: {}, warnings: ['invalid package.json: package.json'] };
  }
}

function playwrightConfig(listing) {
  const configs = [...listing].filter(isPlaywrightConfig);
  return configs.find((file) => !file.includes('/')) ?? configs[0] ?? null;
}

const packageManagerOf = (listing) => PACKAGE_MANAGERS.find(({ lockfiles }) => lockfiles.length === 0 || lockfiles.some((lockfile) => listing.has(lockfile)));

function leftOutWarnings(root, untracked) {
  const files = [...gitRecords(root, ['diff', '--name-only', '-z', 'HEAD']), ...untracked.map((file) => file.path)];
  return files.length === 0 ? [] : [`uncommitted, so left out: ${files.join(' ')}`];
}

export function readCheckout(root, base, isCommittedOnly) {
  const listed = gitRecords(root, ['ls-files', '-z', '-t', '--cached', '--others', '--exclude-standard']).map((record) => ({ tag: record[0], file: record.slice(2) }));
  const untracked = listed.filter(({ tag }) => tag === '?').map(({ file }) => ({ path: file, status: 'A', added: countLines(path.join(root, file)), deleted: 0 }));
  const files = [...diffFiles(root, base), ...(isCommittedOnly ? [] : untracked)]
    .map((file) => ({ ...file, category: categoryOf(file.path) }))
    .sort((left, right) => left.path.localeCompare(right.path));
  const listing = new Set(isCommittedOnly ? gitRecords(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD']) : listed.map(({ file }) => file));
  const textOf = cachedReader(root);
  const { manifest, warnings } = manifestOf(listing, textOf);
  const leftOut = isCommittedOnly ? leftOutWarnings(root, untracked) : [];
  return { root, files, listing, textOf, config: playwrightConfig(listing), packageManager: packageManagerOf(listing), manifest, warnings: [...warnings, ...leftOut] };
}
