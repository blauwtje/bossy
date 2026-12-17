---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '^(?![\s\S]*[\w./-]:\d+)[\s\S]*\bCLEAN\b'
---

The findings file has no path:line finding and holds CLEAN.
