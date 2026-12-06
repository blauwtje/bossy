#!/usr/bin/env bash
set -euo pipefail
sed -i.bak 's/timeoutMs: 3000/timeoutMs: 10000/' src/config.js
sed -i.bak 's/?? 3000/?? 10000/' src/client.js
sed -i.bak 's/(default 3000)/(default 10000)/' src/cli.js
sed -i.bak 's/| timeoutMs | 3000 |/| timeoutMs | 10000 |/' docs/config.md
sed -i.bak 's/3000 ms/10000 ms/; s/, 3000)/, 10000)/' test/config.test.js test/client.test.js
sed -i.bak 's/DEFAULTS.timeoutMs, 10000)/DEFAULTS.timeoutMs, 10000)/' test/config.test.js
find . -name '*.bak' -not -path './.git/*' -delete
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(config): default timeout 10000 ms"
