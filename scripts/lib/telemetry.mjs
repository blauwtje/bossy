import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { appendLine } from './state-files.mjs';
import { contextSize, MODEL_FAMILIES, readUsage, usageCost } from './usage.mjs';

const LOG = process.env.BOSSY_TELEMETRY || path.join(os.homedir(), '.claude/agent-memory/orchestrator/telemetry.jsonl');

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

export function recordTelemetry(agent, text) {
  const transcript = readUsage(text);
  if (transcript.usages.length === 0 || !MODEL_FAMILIES.includes(transcript.model)) return;
  appendLine(LOG, JSON.stringify(telemetryOf(agent, transcript)));
}
