const RUNNER_PREFIX = String.raw`(?:(?:until|while|if|then|do|else|exec)\s+)*(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpm exec|pnpm dlx|yarn|uv run|poetry run|bundle exec|time)\s+)?`;
const LIVE_CHECK = String.raw`curl\b(?=[^\n]*?\s(?:-[a-zA-Z]*f|--fail\b))(?![^\n]*?(?:\s-[a-zA-Z]*[oO](?!\s*\/dev\/null)|\s--output[\s=](?!\/dev\/null)|\s--remote-name|>(?!&|\s*\/dev\/null)))`;
const SYNTAX_OR_LINT = String.raw`(?:ba|z|da|k)?sh -n\b|node (?:--check|-c)\b|(?:shellcheck|eslint|mypy|pyright|golangci-lint)(?![\w-])|biome (?:check|lint|ci)\b|ruff check\b|prettier\b[^\n]*?\s--check\b`;
const PROOF_RUNNER = String.raw`(?:node\b[^\n]*?(?:\s--test\b|run-proof\.mjs|verify\.mjs)|(?:npm|pnpm|yarn|bun)(?: run)? (?:test|check|build|typecheck|lint|verify)\b|(?:vitest|jest|mocha|pytest|tsc|rspec|phpunit)\b|playwright test\b|go (?:test|build|vet)\b|cargo (?:test|build|check|clippy)\b|make (?:test|check)\b|python3? -m (?:pytest|unittest|py_compile)\b|deno test\b|dotnet (?:test|build)\b|mvn\b|(?:\.\/)?gradlew?\b|${SYNTAX_OR_LINT}|${LIVE_CHECK})`;
const PROOF_COMMAND = new RegExp(`^${RUNNER_PREFIX}${PROOF_RUNNER}`);
const QUOTED = /(?<!\\)(?:'[^']*'|"(?:\\.|[^"\\])*")/g;
const SHELL_SEPARATOR = /&&|\|\||(?<![<>])&(?!>)|[;|()`\n]/g;
const SCRIPT_SEPARATOR = /&&|\|\||[;|`'"\n]|\$\(/g;
const SHELL_PROGRAM = /^(?:sudo(?:\s+-\S+)*\s+)?(?:\S*\/)?(?:(?:ba|z|da|k)?sh(?![\w-])|(?:python3?|node|perl|ruby)(?:\s+-)?$)/;
const RUNS_OUTPUT = /[<>]$|^(?:eval|source|\.)\s/;

function splitAt(command, separator, masked = command) {
  const parts = [];
  let from = 0;
  for (const match of masked.matchAll(separator)) {
    parts.push({ text: command.slice(from, match.index).trim(), separator: match[0] });
    from = match.index + match[0].length;
  }
  parts.push({ text: command.slice(from).trim(), separator: '' });
  return parts;
}

const maskQuotes = (command) => command.replace(QUOTED, (quoted) => ' '.repeat(quoted.length));
const splitShell = (command) => splitAt(command, SHELL_SEPARATOR, maskQuotes(command));

export const unquotedShellSegments = (command) => splitAt(maskQuotes(command), SHELL_SEPARATOR).map((part) => part.text).filter(Boolean);

function isRunAsCode(parts, index) {
  const before = parts[index - 1];
  if (before?.separator === '(' && RUNS_OUTPUT.test(before.text)) return true;
  return parts[index].separator === '|' && parts.slice(index + 1).some((part) => SHELL_PROGRAM.test(part.text));
}

export function isProofCall({ command, isBash, isBackground }) {
  if (isBackground) return false;
  const parts = isBash ? splitShell(command) : splitAt(command, SCRIPT_SEPARATOR);
  return parts.some((part, index) => part.separator !== '&' && PROOF_COMMAND.test(part.text) && !isRunAsCode(parts, index));
}
