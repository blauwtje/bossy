#!/usr/bin/env bash
set -euo pipefail
git grep -l get_user_by_email -- backend | xargs perl -pi -e 's/\bget_user_by_email\b/find_user_by_email/g'
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(backend): rename get_user_by_email to find_user_by_email"
