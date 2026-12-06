#!/usr/bin/env bash
set -euo pipefail
sed -i.bak 's/shippingCost(weight, rate)/shippingCost(weight, rate = 5)/' src/shipping.js
sed -i.bak 's/shippingCost(weight, 5)/shippingCost(weight)/' src/order.js
rm -f src/*.bak
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(shipping): default the rate to 5"
