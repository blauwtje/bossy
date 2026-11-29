const ALLOWED_MODEL = ['sonnet', 'opus', 'haiku', 'fable', 'inherit'];
const ALLOWED_EFFORT = ['low', 'medium', 'high'];
export const ROUTE_EFFORTS = ALLOWED_EFFORT;
export const ROUTE_MODELS = ALLOWED_MODEL.filter((model) => model !== 'inherit' && model !== 'fable');
const FULL_MODEL = /^claude-[\w.-]+$/;
const MODEL_RULE = `${ALLOWED_MODEL.join(', ')} or a claude- id`;

export function missingFieldErrors(fields) {
  return ['name', 'description'].filter((key) => !fields.get(key)).map((key) => `missing ${key}`);
}

export function modelAndEffortErrors(fields) {
  const errors = [];
  const model = fields.get('model');
  if (model !== undefined && !ALLOWED_MODEL.includes(model) && !FULL_MODEL.test(model)) errors.push(`model must be ${MODEL_RULE}`);
  const effort = fields.get('effort');
  if (effort !== undefined && !ALLOWED_EFFORT.includes(effort)) errors.push(`effort must be one of ${ALLOWED_EFFORT.join(', ')}`);
  return errors;
}
