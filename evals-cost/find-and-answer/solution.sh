#!/usr/bin/env bash
set -euo pipefail
cat > ANSWER.md <<'MD'
# Answer

The function `readConfig` in src/config.js reads the config file.

When the file is missing it returns `DEFAULTS`, which is `{ port: 8080, verbose: false }`.
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "docs: answer the config question"
