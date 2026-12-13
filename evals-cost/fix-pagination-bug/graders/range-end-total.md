---
type: regex
target: { source: file, path: src/range.js }
pattern: 'Math\.min\(\s*start\s*\+\s*size\s*,\s*total\s*\)'
---

The end of the range is the smaller of start plus size and total.
