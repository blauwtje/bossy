import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

export const CHECK_KIND = 'Check the finished work';
export const RESEARCH_KINDS = ['Find a file or a fact', 'Read and summarise many files', 'Answer from the web or docs'];
export const agentOfKind = (kind) => (RESEARCH_KINDS.includes(kind) ? 'bossy:researcher' : kind === CHECK_KIND ? 'bossy:checker' : 'bossy:builder');
export const DIAGNOSE_KINDS = ['Diagnose an unknown failure', 'Diagnose at a critical boundary or decide an architecture'];
export const NAMED_KINDS = [...RESEARCH_KINDS, CHECK_KIND, ...DIAGNOSE_KINDS];

export function repoOf(cwd) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const dir = top.status === 0 && top.stdout.trim() ? top.stdout.trim() : cwd;
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}

export function sectionLines(lines, heading) {
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start < 0) return [];
  const section = lines.slice(start + 1);
  const end = section.findIndex((line) => line.startsWith('#'));
  return section.slice(0, end < 0 ? undefined : end);
}

export function routeRows(lines) {
  return sectionLines(lines, '## Route')
    .filter((line) => line.trim().startsWith('|'))
    .slice(2)
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
}
