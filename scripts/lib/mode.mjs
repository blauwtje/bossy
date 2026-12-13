import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { writeAtomic } from './state-files.mjs';

export const MODES = ['off', 'lite', 'full'];
export const LINE_STATES = ['on', 'off'];
const MODE_AFTER_INSTALL = 'lite';

const bossyDir = () => path.join(process.env.BOSSY_HOME || os.homedir(), '.claude', 'bossy');
const modeFile = () => path.join(bossyDir(), 'mode');
const lineFile = () => path.join(bossyDir(), 'line');

function globalMode() {
  try {
    const mode = fs.readFileSync(modeFile(), 'utf8').trim();
    return MODES.includes(mode) ? mode : 'off';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return MODE_AFTER_INSTALL;
  }
}

const SESSION_ID = /^[A-Za-z0-9_-]+$/;
const isSessionId = (sessionId) => typeof sessionId === 'string' && SESSION_ID.test(sessionId);
const sessionMarker = (sessionId) => path.join(bossyDir(), 'sessions', sessionId);

export function markSession(sessionId) {
  if (!isSessionId(sessionId)) throw new Error(`markSession: session id ${JSON.stringify(sessionId)} is not letters, digits, _ or -`);
  fs.mkdirSync(path.dirname(sessionMarker(sessionId)), { recursive: true });
  fs.writeFileSync(sessionMarker(sessionId), '');
}

export function modeFor(sessionId) {
  if (isSessionId(sessionId) && fs.existsSync(sessionMarker(sessionId))) return 'full';
  return globalMode();
}

export function setMode(mode) {
  fs.mkdirSync(bossyDir(), { recursive: true });
  writeAtomic(modeFile(), mode + '\n');
}

export function lineState() {
  try {
    const state = fs.readFileSync(lineFile(), 'utf8').trim();
    return LINE_STATES.includes(state) ? state : 'on';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return 'on';
  }
}

export function setLine(state) {
  fs.mkdirSync(bossyDir(), { recursive: true });
  writeAtomic(lineFile(), state + '\n');
}
