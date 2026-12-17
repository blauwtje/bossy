export const SUFFIX = '-orchestrate';
export const PLAIN_ARMS = new Set(['bare', 'passive', 'bare-passive']);
export const RUN_KEYS = { bossy: 'with', passive: 'with', bare: 'without' };
export const INTERLEAVED_ARMS = ['bare', 'control', 'bossy'];
export const CONTROL_LINE = 'Delegate file searches to a Haiku subagent.';

export const LEAD_ARMS = {
  bossy: { model: 'claude-opus-5-5', effort: 'medium', hasPlugin: true },
  'bossy-sonnet': { model: 'claude-sonnet-5-5', effort: 'medium', hasPlugin: true },
  'opus-medium': { model: 'claude-opus-5-5', effort: 'medium', hasPlugin: false },
  'sonnet-medium': { model: 'claude-sonnet-5-5', effort: 'medium', hasPlugin: false }
};

export const GROUPED_ARMS = new Set(['interleaved', 'leads']);
export const baseOf = (name) => (name.endsWith(SUFFIX) ? name.slice(0, -SUFFIX.length) : name);
export const isPluginless = (options) => options.arm === 'bare';
export const evalsOneArm = (options) => isPluginless(options) || RUN_KEYS[options.arm] === 'with';
export const groupArms = (options) => (options.arm === 'leads' ? LEAD_ARMS : Object.fromEntries(INTERLEAVED_ARMS.map((arm) => [arm, { model: options.model, effort: options.effort, hasPlugin: arm === 'bossy' }])));
export const leadStarts = (leadArms) => Object.entries(leadArms).map(([arm, { model, effort }]) => `${arm} on ${model} ${effort === null ? 'with no CLAUDE_CODE_EFFORT_LEVEL' : `at ${effort}`}`).join(', ');
