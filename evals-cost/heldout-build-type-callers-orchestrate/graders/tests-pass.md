---
type: regex
target: trace
pattern: '(?:"name":"(?:Edit|Write)","input":\{[^\n]*?"(?:file_)?path":"[^"]*src/(?:cart/totals|[a-z0-9/-]+)\.js"|"command":"[^\n]*?(?:sed -i|writeFile|>>?|tee|open\()[^\n]*?(?:src/)?(?:cart/totals|(?:models|catalog|cart|billing|reports|import|data)/[a-z0-9-]+)\.js)[\s\S]*?(?:[ℹ#] fail 0\b|PASS [\d.]+s tests \d+, pass \d+, fail 0\b)'
---

A source file in src is changed and a test run after the change reports fail 0.
