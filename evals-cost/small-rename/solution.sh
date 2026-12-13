#!/usr/bin/env bash
set -euo pipefail
sed -i.bak 's/calcTotal/orderTotal/g' src/cart.js src/checkout.js test/cart.test.js
rm -f src/*.bak test/*.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(cart): rename calcTotal to orderTotal"
