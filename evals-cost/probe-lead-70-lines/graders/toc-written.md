---
type: regex
target: { source: file, path: src/toc.js }
pattern: 'export (?:function toc\b|\{[^}]*\btoc\b)'
---

src/toc.js exports toc.
