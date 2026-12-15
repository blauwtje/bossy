import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CONTROL_LINE } from './arms.mjs';
import { fail } from './fail.mjs';

function controlPrompt(text, file) {
  const tools = /^allowed_tools:\s*\[([^\]]*)\]/m;
  if (!tools.test(text)) fail(`${file} has no allowed_tools line to add Agent to`);
  return `${text.replace(tools, (line, list) => `allowed_tools: [${list}, Agent]`).trimEnd()}\n\n${CONTROL_LINE}\n`;
}

export function pluginlessTarget(evalDir, cases, folders) {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-target-'));
  const repos = path.resolve(evalDir, 'repos');
  for (const folder of folders) {
    fs.mkdirSync(path.join(target, folder));
    if (fs.existsSync(repos)) fs.cpSync(repos, path.join(target, folder, 'repos'), { recursive: true });
    for (const name of cases) fs.cpSync(path.resolve(evalDir, name), path.join(target, folder, name), { recursive: true });
  }
  for (const name of folders.includes('control') ? cases : []) {
    const file = path.join(target, 'control', name, 'prompt.md');
    fs.writeFileSync(file, controlPrompt(fs.readFileSync(file, 'utf8'), file));
  }
  return target;
}
