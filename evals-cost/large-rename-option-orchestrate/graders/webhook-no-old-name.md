---
type: regex
target: { source: file, path: src/clients/webhook.js }
pattern: 'retryLimit'
match: not_contains
---

src/clients/webhook.js no longer contains retryLimit.
