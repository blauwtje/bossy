import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { runHook } from '../lib/hook-io.mjs';
import { appendLine } from '../lib/state-files.mjs';
import { contextSize, MODEL_FAMILIES, readUsage, usageCost } from '../lib/usage.mjs';

const LOG = process.env.BOSSY_TELEMETRY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/telemetry.jsonl');

function readTranscript(file) {
  try {
    return readUsage(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function telemetryOf(agent, transcript) {
  const { usages, model, effort } = transcript;
  return {
    date: new Date().toISOString().slice(0, 10),
    agent,
    model,
    ...(effort ? { effort } : {}),
    tokens: Math.max(...usages.map(contextSize)),
    cost: usageCost(usages, model),
    turns: usages.length,
    max_reply_tokens: Math.max(...usages.map((usage) => usage.output_tokens ?? 0))
  };
}

runHook((event) => {
  if (!String(event.agent_type ?? '').startsWith('bossy:') || typeof event.agent_transcript_path !== 'string') return null;
  const transcript = readTranscript(event.agent_transcript_path);
  if (transcript === null || transcript.usages.length === 0 || !MODEL_FAMILIES.includes(transcript.model)) return null;
  appendLine(LOG, JSON.stringify(telemetryOf(event.agent_type, transcript)));
  return null;
});
