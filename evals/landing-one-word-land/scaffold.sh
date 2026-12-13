#!/usr/bin/env bash
set -euo pipefail
rules_dir="$(cd "$(dirname "$0")/../../.claude" && pwd)"

git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p .claude src
sed 's/npm run check/sh check.sh/' "$rules_dir/landing.md" > .claude/landing.md
printf '.claude/worktrees/\n' > .gitignore
printf 'exit 0\n' > check.sh
cat > src/format.js <<'JS'
export function formatPrice(cents) {
  return `EUR ${(cents / 100).toFixed(2)}`;
}
JS
git add -A
git commit -q -m "feat(shop): price formatting"

git worktree add -q -b feature .claude/worktrees/feature
cat > .claude/worktrees/feature/src/cart.js <<'JS'
import { formatPrice } from './format.js';

export function cartLine(item) {
  return `${item.name}: ${formatPrice(item.cents)}`;
}
JS
git -C .claude/worktrees/feature add -A
git -C .claude/worktrees/feature commit -q -m "feat(shop): add the cart line" -m "Proof: npm run check passed"
