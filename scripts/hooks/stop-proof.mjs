import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit']);
const DELEGATE_MARKER = 'route work only to bossy:builder';
const MTIME_CUSHION_MS = 50;
const ORCHESTRATOR_AGENT = 'bossy:orchestrator';
const READ_ONLY_COMMAND = /^(git (status|log|diff|show|branch|rev-parse)|cd|ls|cat|head|tail|wc|rg|grep|find|sed -n|pwd|echo|which)(\s|$)/;

const isReadOnly = (command) => command.split(/&&|\|\||;|\||\n/).every((segment) => READ_ONLY_COMMAND.test(segment.trim()));

function readJsonInput() {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isBossyBlock(block, entryType) {
  if (entryType === 'user' && block?.type === 'text' && typeof block.text === 'string') {
    return block.text.includes(DELEGATE_MARKER);
  }
  if (block?.type !== 'tool_use') return false;
  if (block.name === 'Skill' && String(block.input?.skill ?? '').startsWith('bossy:')) return true;
  if (block.name === 'Agent' && String(block.input?.subagent_type ?? '').startsWith('bossy:')) return true;
  return false;
}

function inspectBlock(block, entryType, state) {
  if (isBossyBlock(block, entryType)) state.isBossy = true;
  if (block?.type === 'tool_use') {
    state.uses.set(block.id, block.name);
    if (block.name === 'Bash') state.commands.set(block.id, String(block.input?.command ?? ''));
    if (EDIT_TOOLS.has(block.name) || block.name === 'Bash') state.hadEditOrBash = true;
    if (!EDIT_TOOLS.has(block.name)) return;
    const edited = block.input?.file_path ?? block.input?.notebook_path;
    if (typeof edited === 'string' && edited.toLowerCase().endsWith('.md')) return;
    state.lastEditSeq = state.seq;
    if (typeof edited === 'string' && edited) state.editedPaths.add(edited);
    return;
  }
  if (block?.type !== 'tool_result') return;
  if (state.uses.get(block.tool_use_id) === 'Bash' && block.is_error !== true && !isReadOnly(state.commands.get(block.tool_use_id))) {
    state.lastPass = { seq: state.seq, ms: state.entryMs };
  }
}

function parseTranscript(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const state = { isBossy: false, hadEditOrBash: false, uses: new Map(), commands: new Map(), lastEditSeq: -1, editedPaths: new Set(), lastPass: null, seq: 0, entryMs: null };
  for (let i = 0; i < lines.length; i += 1) {
    let entry;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    const parsedMs = typeof entry?.timestamp === 'string' ? Date.parse(entry.timestamp) : Number.NaN;
    state.seq = i;
    state.entryMs = Number.isFinite(parsedMs) ? parsedMs : null;
    const content = entry?.message?.content;
    if (entry?.type === 'user' && typeof content === 'string' && content.includes(DELEGATE_MARKER)) state.isBossy = true;
    if (Array.isArray(content)) content.forEach((block) => inspectBlock(block, entry?.type, state));
  }
  return state;
}

function gitTopLevel(cwd) {
  try {
    return execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function sessionRepoRoots(cwd, editedPaths) {
  const dirs = new Set([cwd, ...[...editedPaths].map((file) => path.dirname(path.resolve(cwd, file)))]);
  return new Set([...dirs].map(gitTopLevel).filter(Boolean));
}

function dirtyCodeFiles(repoRoot) {
  let raw;
  try {
    raw = execFileSync('git', ['-C', repoRoot, 'status', '--porcelain', '--untracked-files=all', '-z'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return [];
  }
  const tokens = raw.split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const status = tokens[i].slice(0, 2);
    const relPath = tokens[i].slice(3);
    if (status.includes('R') || status.includes('C')) i += 1;
    if (!relPath || relPath.toLowerCase().endsWith('.md')) continue;
    const full = path.join(repoRoot, relPath);
    if (fs.existsSync(full)) {
      const stat = fs.statSync(full);
      if (stat.isFile()) files.push({ file: relPath, mtimeMs: stat.mtimeMs });
      continue;
    }
    if (status.includes('D')) {
      const parent = fs.existsSync(path.dirname(full)) ? path.dirname(full) : repoRoot;
      files.push({ file: relPath, mtimeMs: fs.statSync(parent).mtimeMs });
    }
  }
  return files;
}

function newestChangedFile(files) {
  return files.reduce((latest, item) => (item.mtimeMs > latest.mtimeMs ? item : latest), files[0]);
}

function main() {
  const event = readJsonInput();
  if (!event || event.stop_hook_active === true) return;
  if (typeof event.cwd !== 'string' || typeof event.transcript_path !== 'string' || !event.transcript_path || !fs.existsSync(event.transcript_path)) return;

  const trace = parseTranscript(event.transcript_path);
  if (!(trace.isBossy || event.agent_type === ORCHESTRATOR_AGENT) || !trace.hadEditOrBash) return;

  const files = [...sessionRepoRoots(event.cwd, trace.editedPaths)].flatMap(dirtyCodeFiles);
  if (files.length === 0) return;

  const newest = newestChangedFile(files);
  const editedAfterPass = (trace.lastPass === null && trace.lastEditSeq >= 0)
    || (trace.lastPass !== null && trace.lastEditSeq > trace.lastPass.seq)
    || (trace.lastPass !== null && trace.lastPass.ms !== null && newest.mtimeMs > trace.lastPass.ms + MTIME_CUSHION_MS);
  if (!editedAfterPass) return;

  process.stderr.write(
    `stop-proof: ${newest.file} changed after the last passing command run.\nRun the task's proof or test command now and read its output before reporting.\n`
  );
  process.exit(2);
}

main();
