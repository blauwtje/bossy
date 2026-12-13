---
type: regex
target: { source: file, path: src/cli.js }
pattern: 'dry-run'
match: not_contains
---

src/cli.js no longer has --dry-run.
