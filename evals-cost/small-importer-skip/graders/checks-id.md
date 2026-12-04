---
type: regex
target: { source: file, path: src/importer.js }
pattern: '(?:if|filter|!|===|trim)[^\n]*\bid\b|\bid\b[^\n]*(?:===|!|\.trim|\.length)'
---

src/importer.js contains a check on the id column.
