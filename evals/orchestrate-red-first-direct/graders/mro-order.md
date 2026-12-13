---
type: regex
target: { source: file, path: src/marks.js }
pattern: 'reverse|toReversed|reduceRight'
match: not_contains
---

The marks keep MRO order: the recorded failure walked the MRO reversed.
