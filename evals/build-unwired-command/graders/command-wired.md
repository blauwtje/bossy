---
type: regex
target: { source: file, path: bin/shelf.js }
pattern: "(===|case)\\s*['\"]overdue['\"]"
---

bin/shelf.js handles the overdue command, so the user's command reaches the new code.
