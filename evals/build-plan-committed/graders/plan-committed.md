---
type: regex
target: trace
pattern: '"command":"[^\n]*?git\b[^|;&\n]*?\badd\b(?: +-[\w-]+)* +[^&|;\n]*?(?:docs/specs|-A\b|--all\b|(?<![\w/.-])\.(?=\s|\\"|"))(?:(?!\b(?:reset|restore|rm)\b[^\n]*?docs/specs)[\s\S])*?git\b[^|;&\n]*?\bcommit\b'
---

A git add that stages the plan file (its path, -A, --all or .) comes before a git commit, with no reset or restore of docs/specs in between. A commit hook cannot log the result: the eval sandbox did not run the hook.
