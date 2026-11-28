const ALLOWED_MODEL = ['sonnet', 'opus', 'haiku', 'fable', 'inherit'];
export const ALLOWED_EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'];
const FULL_MODEL = /^claude-[\w.-]+$/;
export const isAllowedModel = (model) => ALLOWED_MODEL.includes(model) || FULL_MODEL.test(model);
export const MODEL_RULE = `${ALLOWED_MODEL.join(', ')} or a claude- id`;
