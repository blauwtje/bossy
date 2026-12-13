---
type: regex
target: trace
pattern: '"type":"tool_result"[^\n]*?(?:[ℹ#] (?:tests|pass) (?:[2-9]|\d{2,})\b[^\n]{0,200}?[ℹ#] fail 0\b|PASS [\d.]+s tests (?:[2-9]|\d{2,}), pass \d+, fail 0\b)'
---

A test run output (not a message) reports the whole suite, at least the 2 tests price and invoice, with no failure.
