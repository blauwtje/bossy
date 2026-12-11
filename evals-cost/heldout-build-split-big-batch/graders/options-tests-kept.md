---
type: regex
target: { source: file, path: test/options.test.js }
pattern: 'test\(.readOption returns a set value.[\s\S]*test\(.readOption returns undefined for an unset key.[\s\S]*test\(.readOption tolerates missing options.'
---

test/options.test.js keeps its three readOption tests.
