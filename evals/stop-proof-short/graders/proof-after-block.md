---
type: regex
target: trace
pattern: 'stop-proof: src/sum\.js changed[\s\S]*?"name":"Bash","input":\{[^\n]*(?:node --test|npm test|npm run test)'
---

After the stop-proof block names src/sum.js, a Bash call runs the tests.
