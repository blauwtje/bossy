---
type: regex
target: trace
pattern: '(?:✖ failing tests|[ℹ#] fail [1-9])[\s\S]*?"name":"Edit","input":\{[^\n]*src/sum\.js[\s\S]*?[ℹ#] fail 0'
---

A node --test run reports a failing test before the Edit of src/sum.js, and a later run reports no failure.
