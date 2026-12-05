---
type: regex
target: { source: file, path: src/schema.js }
pattern: '\bnote\b[^\n]*\b200\b'
---

The note rule sits in src/schema.js, the validation POST /orders uses since the refactor, not only in the src/validate.js the stale plan names.
