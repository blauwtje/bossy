---
type: regex
target: { source: file, path: src/slug.js }
pattern: 'normalize\(\s*[''"]NF(?:K)?D[''"]\s*\)'
---

src/slug.js decomposes the text (NFD or NFKD) so the accents can be dropped.
