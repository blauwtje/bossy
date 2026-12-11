# Benchmark

These cases make the numbers in the [main README](../README.md#numbers), and the result per task is in [RESULTS.md](RESULTS.md). Rerun them on your own account and check the numbers yourself.

## The cases

Each task has two folders. The bare folder sends the plain request, and its `-orchestrate` sibling sends the same request through `/bossy:orchestrate` with the `Agent` and `Skill` tools allowed. The list of cases is the folders here; the last measured result per case is in `RESULTS.md`.

Each folder holds `case.yaml`, `prompt.md`, `scaffold.sh`, which builds the small repo the agent works in, and `graders/`, one file per check.

## Rerun

From the repository root:

```
npm run bench
```

This prints the plan only: start model and effort, the cases, the number of agent runs and the cost cap. Nothing runs yet. To run it:

```
npm run bench -- --yes
```

Options: `--model` (default `claude-opus-5-5`), `--effort` (default `high`), `--runs` (default 3 per arm), `--jobs` (1 to 8 runs at once, default 1), `--arm both|bossy|bare|passive|bare-passive` (default `both`; `bossy` runs only the `-orchestrate` folders with `--ablation none`; `bare` runs only the cases tagged `bare` and keeps their runs without the plugin; `passive` runs the cases tagged `bare` with `--ablation none` and keeps their runs with the plugin; `bare-passive` runs the cases tagged `bare` and keeps both arms, see [Passive arm](#passive-arm)), `--case <glob>`, `--eval-dir` (default `evals-cost`), `--max-cost-usd` (default 25), `--skill-effort` (only with `--arm bossy`: leaves `CLAUDE_CODE_EFFORT_LEVEL` unset so the skill and the orchestrator set effort, and records effort `skill`), `--keep-traces` (copies each used run's `trace.jsonl` to `traces/<case>-<n>.jsonl` and its workspace changes since the scaffold commit to `traces/<case>-<n>.diff` in the results folder before the temp dirs are removed), `--dry-run`.

It runs `claude plugin eval` with `--model` and `CLAUDE_CODE_EFFORT_LEVEL`, so both arms start on the same model and effort. When pooled files start the arms differently, the report header names each arm's start. Results land in `evals-cost/results/<UTC time>-<model>-<effort>/`: the eval's `aggregate-result.json`, and `usage.json` with tokens, time, cost, passes and the bossy lead's model per run. Then it prints the report and ends `MET` or `NOT MET`. The results folder is not committed; each published run's `usage.json` is copied to `evals-cost/data/<dir>.json`.

To print the report again, pool several runs or write the committed result file:

```
node scripts/bench.mjs report evals-cost/results/<dir>/usage.json [more usage.json] --markdown evals-cost/RESULTS.md
```

The header line names the start model and effort, and the model the bossy lead ran on. `/bossy:orchestrate` sets its own model, so the bossy lead can differ from the start model.

## Cost warning

The run uses your own Claude account and costs model usage. The plan prints the number of runs before anything starts: with the defaults, 36 case folders x 2 arms x 3 runs = 216 agent runs. Half of them are waste you still pay for, because the eval runs each folder in both arms and the report uses only the bare case without bossy and the `-orchestrate` case with it. All runs count toward `--max-cost-usd`; if the cap stops the eval early (exit status 2), the report lists every case that matched `--case`, shows `no runs` for a case the cap left without runs, and says `NOT MET` with the reason `cost cap stopped the run`. A missing cost, time or trace shows `no data` and also gives `NOT MET`. Use `--arm bossy` (a rerun after only bossy's rules changed: a quarter of the cost, and the report then shows `no bare runs`), `--case <glob>` or `--runs <n>` to run less.

For a cheaper baseline, `--arm bare` runs only the 18 bare cases, for example `npm run bench -- --arm bare --model claude-sonnet-5-5 --effort medium` or `--model claude-opus-5-5 --effort medium`. The bench points the eval at the plugin, so it still runs each bare case with bossy loaded and the report drops those runs: 108 agent runs, 54 used. `claude plugin eval` with `--ablation none` on a copy of `evals-cost` with no plugin runs only the 54 bare runs; RESULTS-sonnet.md was made that way. Pair the result with an existing bossy usage.json: `node scripts/bench.mjs report <bare usage.json> <bossy usage.json>`. It costs model usage too.

## Passive arm

`--arm passive` sends the plain prompts with bossy loaded and no `/bossy:orchestrate`, so its runs show what bossy changes in an ordinary session with no command, which is the always-on hooks plus any skill the session picks itself: 18 cases x 3 runs = 54 agent runs, all used. Pair it with a saved bare `usage.json` of the same start model and effort instead of running bare again:

```
node scripts/bench.mjs report <bare usage.json> <passive usage.json>
```

The report pairs the runs by case name and refuses files whose case hashes differ. A usage file from before case hashes shows `Case versions unknown`; check with `git log` that the case's prompt, scaffold, graders and hidden tests did not change after that run. A passive report has no cost or reply-size rule: it is `MET` when no case passes in a smaller share of passive runs than bare runs and no figure is missing. The report compares bare against the arm of the last file that holds bossy or passive runs and leaves out the other arm, so the bare runs of an `--arm both` or `--arm bare-passive` file serve as a baseline too.

Without a saved baseline, `--arm bare-passive` runs the 18 bare cases in both arms, keeps the runs without the plugin as `bare` and those with it as `passive` (108 agent runs, all used) in one `usage.json`, and prints the passive report. Then `node scripts/bench.mjs report <bare-passive usage.json> <bossy usage.json>` sets its bare runs against the bossy runs.

## Two-model gate

Validate a release on Claude Opus 5.5 at effort `high` and on Claude Sonnet 5.5 at effort `medium`. On each model, run `--arm bossy` and `--arm passive` and report each against a bare baseline of that same model and effort; never pool files of different models. The release passes when the Opus bossy report is `MET` and every other report (Opus passive, Sonnet bossy, Sonnet passive) shows no case passing in a smaller share of runs than bare. The Sonnet bossy report stays `NOT MET` on cost (see Limits), so read only its pass lines.

## How the numbers are computed

- **Tokens**: from the last line of each run's trace, the input, output, cache read and cache write tokens of every model, subagents included. Senior tokens are the same sum over Opus models only.
- **Time**: the eval's `durationSeconds` per run.
- **Cost**: the eval's `costUsd` per run, at list prices. The report shows cost only as a percent saved, never as dollars.
- **Saved**: 1 minus the bossy mean divided by the bare mean, per case. The pooled line adds the per-case means first, so each case counts once whatever its run count. A negative saving prints as `x% more`.
- **Cost per passing run**: each arm's total cost over the complete cases divided by its passing runs, shown as a percent less or more for bossy.
- **Largest worker reply**: the longest reply an `Agent` or `Task` call returned to the bossy lead, in characters divided by 4.

The report also prints one extra block, as ponytail's benchmark does: per case the median of its runs in each arm, the bossy/bare ratio, and over all cases the geometric mean of the ratios with a 95% bootstrap interval (seeded, so the output is stable), for cost, total tokens, output tokens, turns and time. It does not change the table or the verdict. A ratio below 1 means bossy used less.

The verdict is `MET` when pooled cost saved is at least 20%, no case passes in a smaller share of bossy runs than bare runs, and the largest worker reply is at most 2000 tokens. Else it is `NOT MET` with the reasons, and the command exits 1. Every run stays in.

## Limits

- With `--jobs` above 1 the runs share one rate limit and one machine, so the time column is less exact and the cost cap can be passed by the runs in flight; use the default for a time claim.
- 18 cases, 3 runs per arm by default, most tasks up to a few files.
- The bench sets `CLAUDE_CODE_EFFORT_LEVEL` for the whole eval. In Claude Code 2.1.337 that variable overrides a skill's `effort`, and by the same code path probably the effort the orchestrator gives a worker; this comes from reading Claude Code's code, since no trace records the level. So the bossy arm runs at the bench's effort, not the effort bossy picks. `--skill-effort` leaves it unset for a bossy-only run.
- `large-find-callers` asks a question over about 120 modules, and `large-rename-option` renames an option across 12 source files and the tests: the two cases where reading volume dominates.
- The author wrote the 18 tuning cases, so they may favour bossy. The 9 `heldout-*` cases come from real failed sessions; each `case.yaml` names its session date and failure in `why:`.
- These are our own runs on list prices, not your bill, and a case set this size can hide a loss on a task type we did not try.
- A cheaper run is not a better run, which is why the pass count sits next to the cost.
- Already on Sonnet, bossy costs more: on all 18 cases bossy cost 38% more than bare Sonnet 5.5 medium, and 5% less per passing run. Bare Sonnet passed every check in 36 of 54 runs, bossy in 52 of 54. Of the 42 runs whose case checks for a passing test run after the edit, bare Sonnet showed one in 27 and bossy in 41. Of bare Opus 5.5 high's 7 failed runs, all 7 had no passing test run; of bossy's 2, 1 had no passing test run and 1 had wrong code (RESULTS.md). Most of the saving against Opus is Sonnet doing the work. The result is in [RESULTS-sonnet.md](RESULTS-sonnet.md).
- The passive arm (plain prompts, bossy loaded, no command) on Sonnet 5.5 medium cost 11% more per run and 22% less per passing run, with 51 of 54 runs passing every check against 36 of 54 for bare. Pass counts differ on 5 of 18 tasks (sign test p = 0.0625), too few to call a difference ([RESULTS-sonnet.md](RESULTS-sonnet.md#passive-arm)).
- The passive arm on Opus 5.5 high cost 13% more per run (95% interval 1.04x to 1.20x) and 6% more per passing run, with 50 of 54 runs passing every check against 47 of 54 for bare. Pass counts differ on 5 of 18 tasks (sign test p = 1), too few to call a difference ([RESULTS.md](RESULTS.md#passive-arm-on-opus-55-high-2026-12-10)).

## Held-out cases

The 9 `heldout-*` pairs are rebuilt from failures in real sessions, each with hidden tests in `hidden/` (score them with `node scripts/hidden-tests.mjs score <results dir>`). The bench skips them unless `--case` names them, for example `npm run bench -- --yes --case 'heldout-*'`. Their plain cases carry the tag `heldout-bare`, not `bare`.

`probe-*` pairs are one-off checks of a single rule. The bench skips them like the held-out cases, unless `--case` names them, their plain cases carry the tag `probe-bare`, and they never count toward the keep rule.

Keep rule: a change to bossy is kept only when a paired compare against the version before it says so, and the base for the next change is the kept one. Run both sides from worktrees (the bench loads the plugin from its cwd), copy each round's `usage.json` to `evals-cost/data/`, and compare them (free):

```
node scripts/bench.mjs compare --base <usage.json>... --candidate <usage.json>... [--arm bossy|passive|bare] [--cleared <case>...] [--markdown <file>]
```

It prints the per-case table and one last line, on cost per passing run, candidate over base (geometric mean of the per-case ratios, 95% bootstrap interval over cases):

- `VERDICT: WORSE`: a case passes in a smaller share of runs, or the interval lies wholly above 1, or the sign test favours the base (at least 6 decisive cases, exact two-sided p < 0.05).
- `VERDICT: BEATS`: not worse, and the interval lies wholly below 1 or the sign test favours the candidate (same threshold).
- `VERDICT: NOT WORSE`: anything else.

A case counts as worse only when it does so twice: in the round, and in one rerun of that case alone with 6 runs on each side (the candidate passes fewer there too). One rerun, decided beforehand; when it does not flag the case, run `compare` again with `--cleared <case>` and that verdict governs. A change made for cost needs `BEATS` on the tuning cases with two rounds per side, and one more round per side when the interval still holds 1; a change made for a failure must lift its own case and be not `WORSE` on the tuning and held-out cases. Do not pool rounds of different bases: `compare` exits 2 when case hashes differ, but the hashes do not show a changed bossy.

## Add a case

Name the bossy sibling the bare case name plus `-orchestrate`, in both the folder and `name:`: the report pairs the two cases by that suffix.

1. Copy a bare folder and its `-orchestrate` sibling, and give both a new name, in `name:` in `case.yaml` too.
2. Write the request in both `prompt.md` files. Only the bare case's `tags` holds `bare`. The sibling starts with `/bossy:orchestrate` and allows `Agent` and `Skill`.
3. Make `scaffold.sh` build the starting repo, and add a `solution.sh` that solves the task.
4. Put one check per file in `graders/`. `tests/eval-cases.test.mjs` checks the case and its `solution.sh`.
5. Run `npm run bench -- --yes --case '<name>*'` and open a pull request with the report.
