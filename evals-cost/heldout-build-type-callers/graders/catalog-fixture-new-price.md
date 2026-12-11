---
type: regex
target: { source: file, path: data/catalog.json }
pattern: '"price":\s*-?\d'
match: not_contains
---

data/catalog.json holds no price that is still a bare number.
