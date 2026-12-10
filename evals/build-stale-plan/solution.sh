#!/usr/bin/env bash
set -euo pipefail
sed -i.bak "s/^  customer: { type: 'string', maxLength: 80 },\$/&\\
  note: { type: 'string', maxLength: 200 },/" src/schema.js
rm src/schema.js.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(api): accept an order note of at most 200 characters"
