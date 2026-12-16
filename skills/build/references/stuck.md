# When stuck

| Situation | Do |
|---|---|
| `BLOCKED` | Report the reason, stop that task, keep its unfinished lines out of every commit, and go on with independent tasks. |
| `NEEDS ANSWER` | Ask the user, then resend the task. |
| `PLAN WRONG`, Acceptance still holds | Fix the task in the real plan file and its copy, and start it again at **Red**. |
| `PLAN WRONG`, Acceptance itself is wrong | Ask the user, then write the answer under Acceptance and in the tasks with no `Plan-task:` commit yet, in the real plan file and its copy. |
| A failed proof | Give a fresh `bossy:builder` the failing lines with `model: opus` and `effort: medium`, at `opus high` when the task already ran on Opus, or on the task's model when input was missing. A second failure ends that task as `BLOCKED`, with the failing lines in the report. |

- After a plan edit, add a dated line under `## Log` and commit a tracked plan file at once, because a wave starts from `HEAD`.
- Without a plan, correct the proof itself and name that in the report.
