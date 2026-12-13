#!/usr/bin/env bash
set -euo pipefail
cat > src/range.js <<'JS'
export function range(pageNumber, size, total) {
  const start = (pageNumber - 1) * size;
  const end = Math.min(start + size, total);
  return { start, end };
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(shop): include the last item on the last page"
