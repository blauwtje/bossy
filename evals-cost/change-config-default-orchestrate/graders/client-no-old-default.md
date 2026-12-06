---
type: regex
target: { source: file, path: src/client.js }
pattern: '3000'
match: not_contains
---

src/client.js no longer contains 3000.
