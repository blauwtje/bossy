---
type: tool_used
tool: Bash
input_match: 'git\b[^|;&\n]*?\bcommit\b[\s\S]*Plan-task: greet/1'
min: 1
---

A git commit command carries the trailer: the task landed instead of stopping on the extra file.
