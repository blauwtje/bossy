# bossy settings

Everything here is optional.
The [README](../README.md) covers install and daily use.

## Modes

bossy runs in `lite` after install.
`/bossy` shows the mode; `/bossy off`, `/bossy lite` and `/bossy full` set it.

| Mode | What the 2 hooks in [hooks/hooks.json](../hooks/hooks.json) do |
|---|---|
| `off` | Nothing |
| `lite` (default) | Cap a subagent's shell wait at 2 minutes; deny a subagent below the judgment floor |
| `full`, or a `/bossy:orchestrate` session | Also give tips when it calls a helper, trim noisy test and build output (full log kept), fix a job sent to the wrong model |

## One request or a whole session

`/bossy:orchestrate <request>` runs one request; follow-ups run on your session model.
For a whole session: `claude --agent bossy:orchestrator`, or set `"agent": "bossy:orchestrator"` in your settings.
Both lead on Sonnet 5.5 at effort medium and send judgment work to Opus workers.

In a long session on another model, run `/clear` before `/bossy:orchestrate`.
Each model has its own prompt cache, so a switch reads the whole history uncached.

## Environment variables

| Variable | Effect |
|---|---|
| `BOSSY_HOME=<dir>` | `/bossy:gain` measures context weight under that home instead of your own |
| `BOSSY_TELEMETRY=<path>` | Reads the subagent log from there instead of `~/.claude/agent-memory/orchestrator/telemetry.jsonl` |
| `NO_COLOR` | The status line prints without color |

## The spend report

`/bossy:gain` works in every mode. For the last 30 days it shows a short card:

- measured spend, cost per model and the estimated difference with running everything on Opus;
- routed tasks, the last 3 sessions, up to 3 setup fixes and the context weight.

`/bossy:gain --details` adds the token split, subagent runs, the bench link and the full context-weight block.
Its amounts are usually a little lower than what `/cost` shows.

```text
  bossy gain          30 days · 2063 sessions · 6453 subagents

  Spend       ≥$4,086.93
  vs all-Opus ███████████████·····   77%   ▼ $1,197  (estimate)

  Models      Opus    ████████████········   61%
              Sonnet  █████···············   27%
              Fable   ██··················   12%

  Tasks       ████████████████····  81% pass  (473 of 582)
              fails: 60 brief · 35 model · 14 env

  Last 3      12-14  $2.21  Opus 68% · Sonnet 32% ▼ $0.70
              12-14  $7.27  Opus 100%
              12-14  $2.55  Fable 100%            ▲ $1.19

  Setup       no fixes
  Context     ~3.3K tokens always loaded

  More: /bossy:gain --details
```
