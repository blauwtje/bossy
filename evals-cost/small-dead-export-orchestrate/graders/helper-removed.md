---
type: regex
target: { source: file, path: src/strings.js }
pattern: 'padLeft'
match: not_contains
---

src/strings.js no longer has padLeft.
