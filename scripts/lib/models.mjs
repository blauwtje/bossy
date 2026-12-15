import { MODEL_FAMILIES } from './usage.mjs';

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

export const familyOf = (model) => String(model ?? '').toLowerCase().split(/[^a-z]+/).find((word) => MODEL_FAMILIES.includes(word));

const modelRank = (model) => MODEL_FAMILIES.indexOf(familyOf(model));
const effortRank = (effort) => EFFORTS.indexOf(effort);

export function isBelow(run, floor) {
  if (modelRank(run.model) !== modelRank(floor.model)) return modelRank(run.model) < modelRank(floor.model);
  return Boolean(floor.effort && run.effort) && effortRank(run.effort) < effortRank(floor.effort);
}
