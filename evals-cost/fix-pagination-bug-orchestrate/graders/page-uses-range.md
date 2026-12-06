---
type: regex
target: { source: file, path: src/page.js }
pattern: 'import \{ range \} from ''\./range\.js'''
---

src/page.js still takes its slice bounds from range.
