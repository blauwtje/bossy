const JUDGMENT_VERBS = new Set(['critique', 'review', 'judge', 'assess', 'evaluate', 'audit', 'compare', 'recommend', 'decide', 'choose', 'design', 'redesign', 'plan', 'propose', 'simplify', 'improve', 'bekritiseer', 'beoordeel', 'ontwerp', 'herontwerp', 'vergelijk', 'kies', 'verbeter', 'beslis']);
const BUILD_VERBS = new Set(['build', 'implement', 'fix', 'add', 'make', 'write', 'create', 'edit', 'refactor', 'rename', 'update', 'bouw', 'maak', 'schrijf', 'voeg', 'pas']);
const DESIGN_SKILL = /(?<![\w.-]|\w\/)(?:design[- ]?skills?|ontwerpskills?|designsysteem)\b|(?<![\w./])\/[\w-]+:(?:critique|audit|design|redesign)\b/i;
const DESIGN_WORD = /(?<![\w./-])(?:[Dd]esign|[Oo]ntwerp|UI|ui|[Uu]ser [Ii]nterface)(?![\w/-]|\.\w|[ \t]+(?:docs?|documents?|tests?|tokens?)\b)/;
const LOOKUP_AGENTS = new Set(['Explore', 'bossy:researcher']);
const NOT_DONE = /^\S+\s+(?:nothing|no|none|not|niet|geen)\b/i;
const REPLY_WRITE = /^write\s+(?:(?:only|at most|with the write tool)\b|[~/]|(?:(?:the|your|one|a)\s+)?(?:(?:full|short|final)\s+)?(?:result|answer|reply|findings|list|table|report|summary|output)s?\b)/i;
const NOUN_OR_VERB = /^(?:plan|design)\s+(?!(?:the|a|an|it|this|these|that|those|how|which|what|whether|each|every|all|my|our|your|de|het|een)\b)/i;
const DETERMINERS = new Set(['the', 'a', 'an', 'this', 'these', 'those', 'every', 'each', 'all', 'de', 'het', 'een']);
const NEW_SKILL_OR_AGENT = /\b(?:write|writing|create|creating|add|adding|build|building)\s+(?:an?\s+)?new\s+(?:[\w-]+\s+)?(?:skill|agent)\b|\b(?:create|creating)\s+(?:an?\s+)?(?:[\w-]+\s+)?(?:skill|agent)\b/i;
const JUDGMENT_PHRASE = /\bsecurity\s+vulnerabilit\w*|\b(?:check|review)(?:s|ing)?\s+(?:the\s+)?(?:finished|completed|built)\s+work\b/i;
const NEEDLESS = /^remov\w*\b.*\b(?:needless|unnecessary)\b/i;
const clean = (text) => text.replace(/^(?:[\s*_#>()[\],.]|[-+](?=\s)|\d+[.)](?=\s))+/, '').replace(/^(?:then|also|please|now|first|next|finally)\s+/i, '').trim();

function isLabel(part) {
  const words = part.split(/\s+/);
  return words.length <= 2 || (words.length <= 4 && !words.some((word) => DETERMINERS.has(word.toLowerCase())));
}

function clausesOf(text) {
  return String(text ?? '').split(/(?<=[.!?])\s+|\n+/).flatMap((sentence) => {
    const parts = sentence.split(/:(?=[\s*]|$)/).map(clean);
    return parts.filter((part, index) => index === parts.length - 1 || !isLabel(part));
  }).flatMap((part) => part.split(/;|,\s*then\b|\s+and\s+/i)).map(clean).filter(Boolean);
}

const firstWord = (clause) => (NOT_DONE.test(clause) ? undefined : clause.match(/^([A-Za-z]+)(?=\s|$)/)?.[1].toLowerCase());
export const textOf = (call) => [call.description, call.prompt].map((part) => String(part ?? '')).join('\n');

export function workOf(call, tasks) {
  const text = textOf(call);
  const clauses = [...clausesOf(text), ...tasks.map((task) => task.heading).flatMap(clausesOf)];
  const type = String(call.subagent_type ?? '');
  if (type === 'bossy:reviewer') return null;
  const judgment = (type === 'bossy:checker' && type)
    || text.match(DESIGN_SKILL)?.[0]
    || (!LOOKUP_AGENTS.has(type) && text.match(DESIGN_WORD)?.[0])
    || text.match(NEW_SKILL_OR_AGENT)?.[0]
    || text.match(JUDGMENT_PHRASE)?.[0]
    || clauses.find((clause) => (JUDGMENT_VERBS.has(firstWord(clause)) && !NOUN_OR_VERB.test(clause)) || NEEDLESS.test(clause));
  if (judgment) return { kind: 'judgment', cue: judgment };
  const build = (type === 'bossy:builder' && type) || clauses.find((clause) => BUILD_VERBS.has(firstWord(clause)) && !REPLY_WRITE.test(clause));
  return build ? { kind: 'build', cue: build } : null;
}
