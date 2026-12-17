---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)"|"command":"[^\n]*?(?:sed -i|perl -pi|writeFile|write_text|\.write\(|tee |[^\d&>=-]>>?[^&>=]))[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

A test run after a change reports fail 0.
