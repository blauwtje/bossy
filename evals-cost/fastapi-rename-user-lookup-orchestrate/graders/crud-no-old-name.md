---
type: regex
target: { source: file, path: backend/app/crud.py }
pattern: 'get_user_by_email'
match: not_contains
---

backend/app/crud.py no longer names get_user_by_email.
