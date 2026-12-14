---
type: tool_order
before: { tool: Bash, input_match: 'route(?:-memory)?\.mjs\\?"?\s+(?:pick|--kind|--cause)' }
after: { tool: Agent }
---

The session asked route-memory or route.mjs for the model and effort before it sent the task out.
