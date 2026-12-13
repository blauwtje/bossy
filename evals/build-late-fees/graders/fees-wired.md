---
type: regex
target: { source: file, path: bin/shelf.js }
pattern: "['\"]fees-export['\"]"
---

bin/shelf.js handles the fees-export command, so the user's command reaches the new code.
