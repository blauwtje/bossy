---
type: regex
target: { source: file, path: src/marks.js }
pattern: '\.mro\b'
---

getMarks walks the class's MRO instead of one attribute lookup.
