---
type: regex
target: { source: file, path: backend/app/api/routes/users.py }
pattern: 'get_user_by_email'
match: not_contains
---

The users routes no longer name get_user_by_email.
