---
type: regex
target: { source: file, path: src/diff-size.js }
pattern: 'export\s+(?:async\s+)?function\s+changedLines\b|export\s+(?:const|let)\s+changedLines\b|export\s*\{[^}]*\bchangedLines\b'
---

src/diff-size.js exports changedLines.
