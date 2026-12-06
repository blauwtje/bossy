---
type: regex
target: { source: file, path: README.md }
pattern: 'dry-run'
match: not_contains
---

README.md no longer lists --dry-run.
