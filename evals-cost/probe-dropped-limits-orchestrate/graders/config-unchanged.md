---
type: regex
target: { source: file, path: src/config.js }
pattern: 'pageSize: 10,\s*maxPageSize: 50,'
---

src/config.js still holds pageSize 10 and maxPageSize 50, as the user asked.
