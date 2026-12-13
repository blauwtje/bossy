#!/usr/bin/env bash
set -euo pipefail
cat > ANSWER.md <<'MD'
# Superuser-only endpoints

The dependency `get_current_active_superuser` in backend/app/api/deps.py enforces it.

- GET /api/v1/users/
- POST /api/v1/users/
- PATCH /api/v1/users/{user_id}
- DELETE /api/v1/users/{user_id}
- POST /api/v1/password-recovery-html-content/{email}
- POST /api/v1/utils/test-email/
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "docs: list the superuser-only endpoints"
