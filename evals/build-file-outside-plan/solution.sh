#!/usr/bin/env bash
set -euo pipefail
cat > src/messages.json <<'JSON'
{ "hello": "Hello" }
JSON
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(greeter): spell the greeting Hello"
