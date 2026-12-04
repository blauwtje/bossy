import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SESSION_ID = /^[A-Za-z0-9_-]+$/;
const root = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = process.env.TMPDIR || '/tmp';
const markerDir = path.join(tmp, 'exo', 'rules');
const rulesOnCue = process.env.EXO_RULES_ON_CUE !== '0';

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function validSessionId(input) {
  return typeof input.session_id === 'string' && SESSION_ID.test(input.session_id) ? input.session_id : null;
}

function isExoSkill(name) {
  return typeof name === 'string' && name.startsWith('exo:');
}

function fullRules() {
  const base = path.join(root, 'BASE.md');
  const code = path.join(root, 'CODE.md');
  return `exo rules, from ${base}:\n${fs.readFileSync(base, 'utf8')}exo code rules, from ${code}:\n${fs.readFileSync(code, 'utf8')}`;
}

function sessionStart(input) {
  if (!rulesOnCue) {
    process.stdout.write(fullRules());
    return;
  }
  const sessionId = validSessionId(input);
  if (sessionId && (input.source === 'compact' || input.source === 'clear')) {
    fs.rmSync(path.join(markerDir, sessionId), { force: true });
  }
  const file = path.join(root, 'rules', 'core.md');
  process.stdout.write(`exo rules, from ${file}:\n${fs.readFileSync(file, 'utf8')}`);
}

function loadRules(input, hookEventName) {
  const sessionId = validSessionId(input);
  if (!sessionId) return;
  const additionalContext = fullRules();
  fs.mkdirSync(markerDir, { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(path.join(markerDir, sessionId), '', { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') return;
    throw error;
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
}

const mode = process.argv[2];
const input = readInput();
if (mode === 'session-start') sessionStart(input);
else if (rulesOnCue && mode === 'prompt' && String(input.prompt ?? '').startsWith('/exo:')) loadRules(input, 'UserPromptSubmit');
else if (rulesOnCue && mode === 'skill' && !input.agent_id && isExoSkill(input.tool_input?.skill)) loadRules(input, 'PreToolUse');
