import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { familyOf } from './models.mjs';
import { RULES } from './route-table.mjs';

const PLAN_FILE = /(?:~\/|\.{1,2}\/|\/)?[\w.@+-]+(?:\/[\w.@+-]+)*\.md\b/g;
const PLAN_FILE_MAX_BYTES = 2 * 1024 * 1024;
const PLAN_MODEL = /\bModel:\s*([\w.-]+)(?:\s+(low|medium|high|xhigh|max)\b(?:\s+(R\d+)\b)?)?/i;

export function planTasks(text, cwd) {
  const task = text.match(/\btask\s+(\d+)\b/i)?.[1];
  if (!task) return [];
  const section = new RegExp('^#{1,6}\\s*Task\\s+' + task + '\\b[:.]?\\s*(.*)$([\\s\\S]*?)(?=^#{1,6}\\s|(?![\\s\\S]))', 'im');
  return [...new Set(text.match(PLAN_FILE) ?? [])].flatMap((name) => {
    const file = path.resolve(cwd, name.replace(/^~(?=\/)/, os.homedir()));
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size > PLAN_FILE_MAX_BYTES) return [];
      const match = fs.readFileSync(file, 'utf8').match(section);
      if (!match) return [];
      const model = match[2].match(PLAN_MODEL);
      return [{ heading: match[1], floor: model && familyOf(model[1]) ? { model: model[1], effort: model[2]?.toLowerCase() } : null, haikuRule: RULES.some((rule) => rule.id === model?.[3] && rule.model === 'haiku') }];
    } catch {
      return [];
    }
  });
}
