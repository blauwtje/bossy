---
type: regex
target: { source: file, path: ANSWER.md }
pattern: '^(?=[\s\S]*invoice-total[^\n]*\b1\b)(?=[\s\S]*payout-report[^\n]*\b2\b)(?=[\s\S]*refund-table[^\n]*\b3\b)(?=[\s\S]*tax-summary[^\n]*\b2\b)(?=[\s\S]*ledger-balance[^\n]*\b3\b)'
---

ANSWER.md gives each caller's argument count on its line: invoice-total 1, payout-report 2, refund-table 3, tax-summary 2, ledger-balance 3.
