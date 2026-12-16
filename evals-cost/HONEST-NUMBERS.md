# Honest numbers

Measured 2026-12-12, not rerun since the 2026-12-13 orchestrator changes, unless a line says otherwise.

## Where bossy wins

3 tasks by the bossy author on a real FastAPI repo, 3 runs each, Claude Code 2.1.346.
The bossy lead ran on Sonnet 5.5 medium; the runs made no Opus call.

| bossy costs | 95% interval | Compared with | Passed |
|---|---|---|---|
| **0.30x** | [0.22, 0.37] | Opus 5.5 xhigh alone | 9/9 vs 9/9 |
| **0.53x** | [0.51, 0.54] | Opus 5.5 medium alone | 9/9 vs 9/9 |

The interval rests on 3 tasks, so it says little about other tasks. [Data](RESULTS.md#pinned-lead--d1466c001).

## Where bossy loses

- **Sonnet alone is cheaper.** On these 3 tasks bossy costs 1.09x [1.05, 1.13] Sonnet 5.5 medium alone, 9% more. [Data](RESULTS.md#pinned-lead--d1466c001).
- **One session of clear work.** On a small fix, a feature and a large feature (2026-12-16), bossy passed no more often than the same Sonnet at effort high alone, and cost 49% to 96% more. [Data](RESULTS.md#task-sizes-2026-12-16).
- **A fixed cost per session.** bossy with `/bossy:orchestrate` adds 1,660 tokens to the first request of a session. That cost is fixed, so it is a larger share of a short session. [Data](RESULTS.md#fixed-overhead-2026-12-13).
- **Hard tasks.** On 2 hard SWE-bench Verified tasks bossy failed where Opus 5.5 xhigh alone passed, 1 run each. Those tasks are probably contaminated: their fixes are public and older than both models. [Data](RESULTS.md#swe-bench-verified-screening-2026-12-13).

## Not measured yet

- What the Opus fallback buys. bossy adds one for judgment work and failed checks; these runs never needed it.
- Delegation and the judgment floor: the bossy lead made 0 Agent calls in 9 of 9 runs.
- A boss on another model: `/bossy:orchestrate` runs on your session model, and these runs had a Sonnet 5.5 boss.
- Large refactors: one task changed 40 modules, with 1 to 3 runs per arm.
- Your bill: these are the project's own runs, on list prices.
- Runs by anyone outside the project: none yet.

## Measure it yourself

`npm run bench -- --arm leads` prints the plan and its cost cap; add `--yes` to run it. See [Rerun](README.md#rerun).
`/bossy:gain` shows what your own sessions spent, per model. If bossy costs you more, `/bossy off` turns it off.
