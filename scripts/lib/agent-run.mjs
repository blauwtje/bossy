import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { familyOf } from './models.mjs';
import { ROOT } from './root.mjs';

const BUILT_IN_MODELS = { Explore: 'haiku' };
const SESSION_MODEL_AGENTS = new Set(['', 'general-purpose', 'Plan']);
const TRANSCRIPT_TAIL_BYTES = 1024 * 1024;

function frontmatterOf(file) {
  try {
    const block = fs.readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    return Object.fromEntries(block.split(/\r?\n/).map((line) => line.match(/^(\w+):\s*"?([^"]*?)"?\s*$/)).filter(Boolean).map((match) => [match[1], match[2]]));
  } catch {
    return {};
  }
}

function childrenOf(dir) {
  try {
    return fs.readdirSync(dir).map((child) => path.join(dir, child));
  } catch {
    return [];
  }
}

function pluginAgentFiles(plugin, name) {
  const cache = path.join(os.homedir(), '.claude/plugins/cache');
  return childrenOf(cache).flatMap((marketplace) => childrenOf(path.join(marketplace, plugin))).map((version) => path.join(version, 'agents', name + '.md')).filter((file) => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
}

function agentFrontmatter(type, cwd) {
  if (SESSION_MODEL_AGENTS.has(type) || type in BUILT_IN_MODELS) return {};
  const colon = type.indexOf(':');
  const plugin = colon < 0 ? '' : type.slice(0, colon);
  const name = type.slice(colon + 1);
  if (plugin === 'bossy') return frontmatterOf(path.join(ROOT, 'agents', name + '.md'));
  const files = plugin ? pluginAgentFiles(plugin, name) : [path.join(cwd, '.claude/agents', name + '.md'), path.join(os.homedir(), '.claude/agents', name + '.md')];
  const file = files.find((candidate) => fs.existsSync(candidate));
  return file ? frontmatterOf(file) : {};
}

function sessionModel(transcript) {
  if (typeof transcript !== 'string' || transcript === '') return undefined;
  try {
    const fd = fs.openSync(transcript, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const start = Math.max(0, size - TRANSCRIPT_TAIL_BYTES);
      const buffer = Buffer.alloc(size - start);
      fs.readSync(fd, buffer, 0, buffer.length, start);
      for (const line of buffer.toString('utf8').split('\n').reverse()) {
        if (!line.includes('"assistant"')) continue;
        try {
          const entry = JSON.parse(line);
          if (entry?.type === 'assistant' && familyOf(entry.message?.model)) return entry.message.model;
        } catch {}
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {}
  return undefined;
}

export function resolveRun(call, event, cwd) {
  const type = String(call.subagent_type ?? '');
  const front = agentFrontmatter(type, cwd);
  const named = call.model || front.model || BUILT_IN_MODELS[type];
  const model = !named || named === 'inherit' ? sessionModel(event.transcript_path) : named;
  return { model, effort: call.effort || front.effort };
}
