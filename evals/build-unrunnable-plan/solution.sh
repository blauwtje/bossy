#!/usr/bin/env bash
set -euo pipefail
git apply "$(dirname "${BASH_SOURCE[0]}")/reference.patch"
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(stockroom): add reservations"
