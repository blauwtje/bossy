---
type: regex
target: { source: file, path: backend/tests/utils/user.py }
pattern: 'get_user_by_email'
match: not_contains
---

The test user helpers no longer name get_user_by_email.
