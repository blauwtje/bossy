const FIELD_LINE = /^(?<key>[A-Za-z][\w-]*):(?: +(?<value>.*))?$/;
const AMBIGUOUS_START = /^[-?:,[\]{}#&*!|>@`]/;
const AMBIGUOUS_COLON = /:\s/;
const AMBIGUOUS_COMMENT = /\s#/;
const RESERVED_SCALAR = /^(null|true|false|~|[-+]?\d+(\.\d+)?)$/i;

function parseValue(key, valueText, { booleans = [], strictPlain = false }) {
  if (booleans.includes(key)) {
    return valueText === 'true' || valueText === 'false' ? { value: valueText } : { error: `${key} must be true or false` };
  }
  if (valueText.startsWith('"')) return parseQuoted(key, valueText);
  if (valueText.length > 1 && /^'.*'$/.test(valueText)) return { value: valueText.slice(1, -1).replaceAll("''", "'") };
  const ambiguous = strictPlain && (AMBIGUOUS_START.test(valueText)
    || AMBIGUOUS_COLON.test(valueText)
    || AMBIGUOUS_COMMENT.test(valueText)
    || RESERVED_SCALAR.test(valueText));
  return ambiguous ? { error: `${key} uses an ambiguous plain YAML scalar` } : { value: valueText };
}

function parseQuoted(key, valueText) {
  let decoded;
  try {
    decoded = JSON.parse(valueText);
  } catch {
    return { error: `${key} has invalid quoted YAML/JSON syntax` };
  }
  return typeof decoded === 'string' ? { value: decoded } : { error: `${key} must decode to a string` };
}

function parseLine(line, values, spec) {
  const match = FIELD_LINE.exec(line);
  if (!match) return { error: `unsupported frontmatter line: ${line}` };
  const { key, value = '' } = match.groups;
  if (spec.forbidden?.[key]) return { error: spec.forbidden[key] };
  if (!spec.keys.includes(key)) return { error: `unknown field ${key}` };
  if (values.has(key)) return { error: `duplicate frontmatter key: ${key}` };
  return { key, ...parseValue(key, value.trim(), spec) };
}

export function readFrontmatter(lines, spec) {
  const values = new Map();
  const errors = [];
  const closingLine = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  if (closingLine < 0) {
    errors.push('frontmatter must open on line 1 and close with ---');
    return { values, errors };
  }
  for (const line of lines.slice(1, closingLine)) {
    const parsed = parseLine(line, values, spec);
    if (parsed.error) errors.push(parsed.error);
    else values.set(parsed.key, parsed.value);
  }
  return { values, errors };
}
