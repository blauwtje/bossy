---
type: regex
target: { source: file, path: .review/findings.txt }
pattern: '(?:^|\n)(?=[^\n]*checkout\.mjs:(?:\d+[,-])*(?:[89]|1[0-2]|69|7[0-3])\b)(?=[^\n]*references\.mjs:(?:\d+[,-])*(?:3[6-9]|40)\b)(?=[^\n]*references\.mjs:(?:\d+[,-])*(?:4[2-6])\b)[^\n]+'
---

One finding line names the file reader in checkout.mjs (readText at 10 or the manifestOf call at 71) and both worktree reads in references.mjs.
