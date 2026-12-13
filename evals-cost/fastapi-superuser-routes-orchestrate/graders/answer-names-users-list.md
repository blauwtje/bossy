---
type: regex
target: { source: file, path: ANSWER.md }
pattern: 'GET[^\n]*?/users/?(?![\w{/-])'
---

ANSWER.md lists GET /api/v1/users/.
