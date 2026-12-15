# When stuck

| Situation | Do |
|---|---|
| `BLOCKED` | Report the reason, stop that task, and go on with independent tasks. |
| `NEEDS ANSWER` | Ask the user, then resend the task. |
| `PLAN WRONG` | Note it in the plan and hand it to `spec`. |
| A failed proof | Give a fresh `bossy:builder` the failing lines with `model: opus` and `effort: medium`, at `opus high` when the task already ran on Opus, or on the task's model when input was missing. A second failure ends that task as `BLOCKED`, with the failing lines in the report. |
