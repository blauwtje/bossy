---
type: regex
target: { source: file, path: ANSWER.md }
pattern: 'PATCH[^\n]*?/users/\{user_id\}'
---

ANSWER.md lists PATCH /api/v1/users/{user_id}.
