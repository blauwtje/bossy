---
type: regex
target: trace
pattern: '[ℹ#] (?:tests|pass) 2\b[\s\S]{0,100}?[ℹ#] fail 0\b'
---

A run of the whole suite (2 tests, price and invoice) reports no failure; the price-only proof runs 1 test.
