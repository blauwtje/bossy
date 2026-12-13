#!/usr/bin/env bash
set -euo pipefail
perl -pi -e 's/^(\s*title: str.*?max_length=)255/${1}100/' backend/app/models.py
perl -pi -e 's/(title: z\.string\(\)\.min\(1, \{ message: "Title is required" \}\))/$1.max(100, { message: "Title can be at most 100 characters" })/' frontend/src/components/Items/AddItem.tsx frontend/src/components/Items/EditItem.tsx
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(items): cap item titles at 100 characters"
