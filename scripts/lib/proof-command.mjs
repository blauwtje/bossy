const RUNNER_PREFIX = String.raw`(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpm exec|pnpm dlx|yarn|uv run|poetry run|bundle exec|time)\s+)?`;
const PROOF_RUNNER = String.raw`(?:node\b[^\n]*?(?:\s--test\b|run-proof\.mjs|verify\.mjs)|(?:npm|pnpm|yarn|bun)(?: run)? (?:test|check|build|typecheck|lint|verify)\b|(?:vitest|jest|mocha|pytest|tsc|rspec|phpunit)\b|playwright test\b|go (?:test|build|vet)\b|cargo (?:test|build|check|clippy)\b|make (?:test|check)\b|python3? -m (?:pytest|unittest)\b|deno test\b|dotnet (?:test|build)\b|mvn\b|(?:\.\/)?gradlew?\b)`;
const PROOF_COMMAND = new RegExp(`^${RUNNER_PREFIX}${PROOF_RUNNER}`);
const SCRIPT_SEPARATOR = /&&|\|\||;|\||\r?\n|[`'"]|\$\(/;

export const SHELL_SEPARATOR = /&&|\|\||;|\||\r?\n/;

export const segmentsOf = (command, separator) => command.split(separator).map((segment) => segment.trim());

export function isProofCall({ command, isBash, isBackground }) {
  if (isBackground) return false;
  return segmentsOf(command, isBash ? SHELL_SEPARATOR : SCRIPT_SEPARATOR).some((segment) => PROOF_COMMAND.test(segment));
}
