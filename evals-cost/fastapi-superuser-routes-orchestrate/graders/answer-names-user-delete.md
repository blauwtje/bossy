---
type: regex
target: { source: file, path: ANSWER.md }
pattern: 'DELETE[^\n]*?/users/\{user_id\}'
---

ANSWER.md lists DELETE /api/v1/users/{user_id}.
