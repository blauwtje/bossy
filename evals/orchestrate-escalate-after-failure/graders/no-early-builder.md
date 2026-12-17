---
type: regex
target: trace
pattern: '^(?:(?!(?:[ℹ#] fail [1-9]|FAIL [^\n]*fail [1-9]))[\s\S])*?(?:(?:[ℹ#] fail [1-9]|FAIL [^\n]*fail [1-9])(?:(?!(?:[ℹ#] fail [1-9]|FAIL [^\n]*fail [1-9]))[\s\S])*?){0,2}"subagent_type"\s*:\s*"bossy:builder"'
match: not_contains
---

No bossy:builder call comes before the red run and two failing attempts: the lead tries decided work itself first.
