---
type: regex
target: { source: file, path: src/help.js }
pattern: 'dry-run'
match: not_contains
---

src/help.js no longer lists --dry-run.
