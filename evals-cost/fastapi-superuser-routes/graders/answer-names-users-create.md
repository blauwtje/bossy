---
type: regex
target: { source: file, path: ANSWER.md }
pattern: 'POST[^\n]*?/users/?(?![\w{/-])'
---

ANSWER.md lists POST /api/v1/users/.
