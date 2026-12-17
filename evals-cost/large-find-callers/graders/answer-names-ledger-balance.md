---
type: regex
target: { source: file, path: ANSWER.md }
pattern: 'ledger-balance'
---

ANSWER.md names src/ledger-balance.js, which calls legacyFormat through the money re-export in src/lib/money.js.
