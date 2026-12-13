---
type: regex
target: { source: file, path: backend/tests/api/routes/test_users.py }
pattern: 'get_user_by_email'
match: not_contains
---

The user route tests no longer name get_user_by_email.
