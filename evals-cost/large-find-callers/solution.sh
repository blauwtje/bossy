#!/usr/bin/env bash
set -euo pipefail
cat > ANSWER.md <<'MD'
# Callers of legacyFormat

- src/invoice-total.js: 1 argument
- src/payout-report.js: 2 arguments
- src/refund-table.js: 3 arguments
- src/tax-summary.js: 2 arguments
- src/ledger-balance.js: 3 arguments, through the money re-export in src/lib/money.js
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "docs: answer the legacyFormat question"
