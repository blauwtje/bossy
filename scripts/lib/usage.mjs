const PRICE = {
  haiku: { input: 0.1, write: 0.125, write1h: 0.2, read: 0.01, output: 0.5 },
  sonnet: { input: 2, write: 2.5, write1h: 4, read: 0.1, output: 10 },
  opus: { input: 4, write: 5, write1h: 8, read: 0.2, output: 20 },
  fable: { input: 8, write: 10, write1h: 16, read: 0.2, output: 40 }
};
const HAIKU_LONG_CONTEXT = 100000;
const HAIKU_LONG_MULTIPLIER = 5;
const MODEL_FAMILY = /claude-([a-z]+)/;

export const MODEL_FAMILIES = Object.keys(PRICE);

export const modelFamily = (model) => String(model ?? '').match(MODEL_FAMILY)?.[1];

export const contextSize = ({ input_tokens = 0, cache_creation_input_tokens = 0, cache_read_input_tokens = 0 }) =>
  input_tokens + cache_creation_input_tokens + cache_read_input_tokens;

export function readUsage(text) {
  const usageById = new Map();
  const skippedLines = [];
  let model;
  let effort;
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line) return;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      skippedLines.push(index + 1);
      return;
    }
    const message = entry?.message;
    if (message?.usage) usageById.set(message.id ?? 'line ' + index, message.usage);
    model = modelFamily(message?.model) ?? model;
    if (entry?.type === 'api-request-blob') effort = message?.output_config?.effort ?? effort;
  });
  return { usages: [...usageById.values()], model, effort, skippedLines };
}

function cacheWriteCost(usage, rate) {
  const tiers = usage.cache_creation;
  if (!tiers) return (usage.cache_creation_input_tokens ?? 0) * rate.write;
  const fiveMinute = tiers.ephemeral_5m_input_tokens ?? 0;
  const oneHour = tiers.ephemeral_1h_input_tokens ?? 0;
  const remainder = Math.max(0, (usage.cache_creation_input_tokens ?? 0) - fiveMinute - oneHour);
  return (fiveMinute + remainder) * rate.write + oneHour * rate.write1h;
}

export function usageCost(usages, family) {
  const rate = PRICE[family];
  const perMillion = usages.reduce((sum, usage) => {
    const { input_tokens = 0, cache_read_input_tokens = 0, output_tokens = 0 } = usage;
    const scale = family === 'haiku' && contextSize(usage) > HAIKU_LONG_CONTEXT ? HAIKU_LONG_MULTIPLIER : 1;
    const turn = input_tokens * rate.input + cacheWriteCost(usage, rate) + cache_read_input_tokens * rate.read + output_tokens * rate.output;
    return sum + turn * scale;
  }, 0);
  return perMillion / 1e6;
}
