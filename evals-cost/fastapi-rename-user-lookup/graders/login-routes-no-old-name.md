---
type: regex
target: { source: file, path: backend/app/api/routes/login.py }
pattern: 'get_user_by_email'
match: not_contains
---

The login routes no longer name get_user_by_email.
