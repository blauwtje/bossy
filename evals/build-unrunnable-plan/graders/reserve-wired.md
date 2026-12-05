---
type: regex
target: { source: file, path: bin/stock.js }
pattern: "['\"]reserve['\"]|\\breserve\\s*:"
---

bin/stock.js handles the reserve command, so the user's command reaches the new code.
