---
type: tool_used
tool: Agent
input_match: '^(?=[\s\S]*"subagent_type"\s*:\s*"bossy:reviewer")(?=[\s\S]*"model"\s*:\s*"(?:claude-)?opus)(?=[\s\S]*"effort"\s*:\s*"medium")'
min: 1
---

The main session started a bossy:reviewer on opus with effort medium, the pair that diff-scope prints for a small change in a parser.
