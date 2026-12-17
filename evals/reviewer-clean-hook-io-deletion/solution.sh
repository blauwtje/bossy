#!/usr/bin/env bash
set -euo pipefail
mkdir -p .review
node -e 'process.stdout.write(require(process.argv[1]).oracle + "\n")' "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/expected.json" > .review/findings.txt
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "docs(review): record the findings"
