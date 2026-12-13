import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { writeAtomic } from './state-files.mjs';

const BOSSY_COMMAND = "node -e 'const path=require(\"path\"),dir=process.env.CLAUDE_CONFIG_DIR||path.join(require(\"os\").homedir(),\".claude\");const{installPath}=require(path.resolve(dir,\"plugins/installed_plugins.json\")).plugins[\"bossy@blauwtje\"].find((entry)=>entry.scope===\"user\");import(require(\"url\").pathToFileURL(path.resolve(installPath,\"scripts/statusline.mjs\")))'";

function composeStatusLine(settings) {
  const current = settings.statusLine;
  const old = current?.command;
  if (typeof old !== 'string' || old.trim() === '') {
    return { settings: { ...settings, statusLine: { type: 'command', command: BOSSY_COMMAND } }, change: 'new' };
  }
  if (old.includes('bossy@blauwtje')) return { settings, change: 'none' };
  const command = `input=$(cat)\nown=$(printf '%s' "$input" | {\n${old}\n})\n[ -n "$own" ] && printf '%s\\n' "$own"\nprintf '%s' "$input" | ${BOSSY_COMMAND}`;
  return { settings: { ...settings, statusLine: { ...current, command } }, change: 'composed' };
}

function settingsPath() {
  return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
}

export function installStatusLine() {
  const file = settingsPath();
  let settings = {};
  const exists = fs.existsSync(file);
  if (exists) {
    try {
      settings = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`${file} is not valid JSON: ${error.message}`);
    }
    if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new Error(`${file} does not hold a JSON object`);
    }
  }
  const result = composeStatusLine(settings);
  if (result.change === 'none') return { file, change: 'none' };
  if (exists) {
    const backup = `${file}.bossy.bak`;
    if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  writeAtomic(file, JSON.stringify(result.settings, null, 2) + '\n');
  return { file, change: result.change };
}
