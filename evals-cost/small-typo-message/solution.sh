#!/usr/bin/env bash
set -euo pipefail
sed -i.bak 's/emial/email/g' src/validate.js src/signup.js test/signup.test.js
rm -f src/*.bak test/*.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "fix(signup): fix typo in the email error message"
