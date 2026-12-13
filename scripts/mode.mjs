import process from 'node:process';
import { installStatusLine } from './lib/statusline-setup.mjs';
import { LINE_STATES, MODES, lineState, modeFor, setLine, setMode } from './lib/mode.mjs';

const [mode, state] = process.argv.slice(2);
function refuse(kind, value, allowed) {
  console.error(`unknown ${kind} '${value}': use ${allowed.join(', ')}`);
  process.exit(1);
}

if (mode === 'line') {
  if (state !== undefined) {
    if (!LINE_STATES.includes(state)) refuse('line state', state, LINE_STATES);
    setLine(state);
  }
  console.log(`line ${lineState()}`);
  if (state === 'on') {
    let setup;
    try {
      setup = installStatusLine();
    } catch (error) {
      console.error(`status line not set: ${error.message}; fix that file, then run /bossy line on again`);
      process.exit(1);
    }
    const { file, change } = setup;
    if (change === 'new') console.log(`status line set in ${file}`);
    if (change === 'composed') console.log(`bossy added below your status line in ${file}`);
  }
} else {
  if (mode !== undefined) {
    if (!MODES.includes(mode)) refuse('mode', mode, MODES);
    setMode(mode);
  }
  console.log(modeFor());
}
