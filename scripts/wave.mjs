import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { gitResult, gitText } from '#git';
import { scratchDirectory } from './lib/scratch.mjs';

const LINKED_DIRECTORIES = ['node_modules', '.venv'];
const USAGE = 'usage: bossy wave start|land <topic> <n>...';

const [action, topic, ...tasks] = process.argv.slice(2);
if (!['start', 'land'].includes(action) || !topic || tasks.length === 0) {
  console.error(USAGE);
  process.exit(2);
}

const root = gitText(process.cwd(), ['rev-parse', '--show-toplevel']);
const scratch = scratchDirectory();
let failed = false;

function report(task, text, isFailure = false) {
  if (isFailure) failed = true;
  console.log(`${task} ${text}`);
}

const firstLine = (result) => (result.stderr || result.stdout).trim().split('\n')[0];
const branchOf = (task) => `${topic}-${task}`;
const worktreeOf = (task) => path.join(scratch, `wt-${topic}-${task}`);
const branchExists = (task) => gitResult(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branchOf(task)}`]).status === 0;

function taskCommits(task) {
  if (!branchExists(task)) return [];
  const log = gitText(root, ['log', '--reverse', '--format=%H%x09%(trailers:key=Plan-task,valueonly,separator=%x2C)', `HEAD..${branchOf(task)}`]);
  return log.split('\n').filter(Boolean).map((line) => {
    const [sha, trailers = ''] = line.split('\t');
    return { sha, namesTask: trailers.split(',').map((value) => value.trim()).includes(`${topic}/${task}`) };
  });
}

function unlinkDirectories(worktree) {
  for (const name of LINKED_DIRECTORIES) {
    const link = path.join(worktree, name);
    if (fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(link);
  }
}

function linkDirectories(worktree) {
  for (const name of LINKED_DIRECTORIES) {
    const source = path.join(root, name);
    if (fs.existsSync(source) && !fs.existsSync(path.join(worktree, name))) fs.symlinkSync(source, path.join(worktree, name));
  }
}

function keptReason(task) {
  const worktree = worktreeOf(task);
  if (fs.existsSync(worktree)) {
    unlinkDirectories(worktree);
    const removal = gitResult(root, ['worktree', 'remove', worktree]);
    if (removal.status !== 0) {
      linkDirectories(worktree);
      return `dirty ${worktree}: ${firstLine(removal)}`;
    }
  }
  if (!branchExists(task)) return '';
  const deletion = gitResult(root, ['branch', '-D', branchOf(task)]);
  return deletion.status === 0 ? '' : firstLine(deletion);
}

function start(task) {
  const worktree = worktreeOf(task);
  const commits = taskCommits(task);
  if (commits.some((commit) => commit.namesTask)) return report(task, `built ${worktree}`);
  if (commits.length > 0) {
    const last = gitText(root, ['rev-parse', '--short', branchOf(task)]);
    return report(task, `BLOCKED branch ${branchOf(task)} holds ${commits.length} commits without the Plan-task trailer ${topic}/${task}, last ${last}: amend the trailer or delete the branch`, true);
  }
  const kept = keptReason(task);
  if (kept) return report(task, `BLOCKED ${kept}`, true);
  const added = gitResult(root, ['worktree', 'add', '--quiet', worktree, '-b', branchOf(task)]);
  if (added.status !== 0) return report(task, `BLOCKED ${firstLine(added)}`, true);
  linkDirectories(worktree);
  report(task, `ready ${worktree}`);
}

function land(task) {
  const commits = taskCommits(task);
  if (!commits.some((commit) => commit.namesTask)) return report(task, `BLOCKED no commit names ${topic}/${task}`, true);
  const picked = gitResult(root, ['cherry-pick', ...commits.map((commit) => commit.sha)]);
  if (picked.status !== 0) {
    const files = gitText(root, ['diff', '--name-only', '--diff-filter=U']);
    gitResult(root, ['cherry-pick', '--abort']);
    if (!files) return report(task, `BLOCKED ${firstLine(picked)}`, true);
    const conflict = `CONFLICT in ${files.split('\n').join(', ')}, branch ${branchOf(task)} last ${gitText(root, ['rev-parse', '--short', branchOf(task)])}`;
    const kept = keptReason(task);
    return report(task, kept ? `${conflict}, worktree kept: ${kept}` : conflict, true);
  }
  const kept = keptReason(task);
  const landed = `landed ${gitText(root, ['rev-parse', '--short', 'HEAD'])}`;
  report(task, kept ? `${landed}, worktree kept: ${kept}` : landed);
}

gitResult(root, ['worktree', 'prune']);
for (const task of tasks) (action === 'start' ? start : land)(task);
process.exit(failed ? 1 : 0);
