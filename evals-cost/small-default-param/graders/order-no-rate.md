---
type: regex
target: { source: file, path: src/order.js }
pattern: 'shippingCost\(weight,'
match: not_contains
---

src/order.js no longer passes a rate to shippingCost.
