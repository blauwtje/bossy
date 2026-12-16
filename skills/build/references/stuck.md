# When stuck

| Situation | Do |
|---|---|
| `BLOCKED` | Report the reason, stop that task, and go on with independent tasks. |
| `NEEDS ANSWER` | Ask the user, then resend the task. |
| `PLAN WRONG`, Acceptance still holds | Fix the task in the real plan file and its copy, add a dated line under `## Log`, see the new proof fail on the missing behaviour, and go on. Commit a tracked plan file with that task. |
| `PLAN WRONG`, Acceptance itself is wrong | Ask the user, then write the answer in the real plan file and its copy, only in tasks with no `Plan-task:` commit yet. |
| A failed proof | Give a fresh `bossy:builder` the failing lines with `model: opus` and `effort: medium`, at `opus high` when the task already ran on Opus, or on the task's model when input was missing. A second failure ends that task as `BLOCKED`, with the failing lines in the report. |
