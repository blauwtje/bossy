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
- **Real fixes from sessions, Sonnet alone again cheaper.** On 9 heldout cases from real sessions (2026-12-17), bossy on a Sonnet 5.5 medium lead passed as often as Sonnet 5.5 medium alone and cost more per passed run. [Data](RESULTS.md#lead-models-2026-12-17).
- **Hard tasks.** On 2 hard SWE-bench Verified tasks bossy failed where Opus 5.5 xhigh alone passed, 1 run each. Those tasks are probably contaminated: their fixes are public and older than both models. [Data](RESULTS.md#swe-bench-verified-screening-2026-12-13).

### Lead models, 9 cases from real sessions, 2 runs each

| Lead | Passed | Cost of 18 runs | Cost per passed run | bossy-sonnet costs |
| --- | --- | --- | --- | --- |
| bossy, Sonnet 5.5 medium lead | 16/18 | $3.91 | $0.24 [0.13, 0.39] | |
| Sonnet 5.5 medium alone | 16/18 | $2.29 | $0.14 [0.09, 0.23] | 1.71x [1.36, 2.19] |
| Opus 5.5 medium alone | 16/18 | $5.59 | $0.35 [0.21, 0.57] | 0.70x [0.58, 0.84] |
| bossy, Opus 5.5 medium lead | 15/18 | $7.64 | $0.51 [0.29, 0.85] | 0.48x [0.40, 0.54] |

Without heldout-free-returns (8 cases), bossy-sonnet costs 1.74x [1.37, 2.25] per passed run of Sonnet 5.5 medium alone.
Limits: 2 runs per case and 9 cases, so a pass rate is only a rough sign; costs are list prices as `claude` reports them.
An Opus lead cost about twice the Sonnet lead and passed no more often, so bossy now leads on Sonnet 5.5 medium.

### Every task size, losses included

| Task | bossy passed | Plan mode passed | Sonnet 5.5 high passed | Cost vs plan mode | Cost vs Sonnet 5.5 high |
| --- | --- | --- | --- | --- | --- |
| Small fix | 3/3 | 1/3 | 3/3 | 0.58x | 1.63x |
| Feature | 2/2 | 2/2 | 2/2 | 0.47x | 1.49x |
| Large feature | 2/2 | 2/2 | 2/2 | 0.57x | 1.96x |
| 40 modules | 1/2 | 2/2 | 0/1 | 0.35x | 1.05x |
| 40 modules, two fresh sessions | 3/3 | not run | 0/3 | not run | 1.24x |

The number after the slash is the number of runs.
For a small fix or a feature that fits in one session, Sonnet 5.5 high can do it without bossy.
bossy cost 1.05x to 1.96x of Sonnet 5.5 high alone in these one-session runs.
The 0.35x is on 40 modules, where bossy passed 1 of 2 runs and plan mode 2 of 2.
On 40 modules in one session bossy passed 1 of 2 and Sonnet 5.5 high alone 0 of 1: too few runs to tell.
The large feature counts only the 2 bossy runs after a fix to `/bossy:orchestrate`; the 2 runs before it also passed but cost 1.42x of plan mode.
Over two sessions, where bossy passed more often, it also cost more:
bossy cost 1.24x as much as Sonnet 5.5 high alone here.
Measured 2026-12-16, 1 task per size, before `/bossy:spec` and `/bossy:build` were trimmed. [Data](RESULTS.md#task-sizes-2026-12-16).

## Not measured yet

- What the Opus fallback buys. bossy adds one for judgment work and failed checks; on the 9 heldout cases (2026-12-17) Opus workers ran in 3 of 18 runs. [Data](RESULTS.md#lead-models-2026-12-17).
- Whether delegation pays: in those runs the Sonnet lead started 8 workers in 7 of 18 runs, and the graders score only the final code.
- Large refactors: one task changed 40 modules, with 1 to 3 runs per arm.
- Your bill: these are the project's own runs, on list prices.
- Runs by anyone outside the project: none yet.

## Measure it yourself

`npm run bench -- --arm leads` prints the plan and its cost cap; add `--yes` to run it. See [Rerun](README.md#rerun).
`/bossy:gain` shows what your own sessions spent, per model. If bossy costs you more, `/bossy off` turns it off.
