# Benchmark

These cases make the numbers in the [main README](../README.md#numbers), and the result per task is in [RESULTS.md](RESULTS.md). Rerun them on your own account and check the numbers yourself.

## The cases

Each task has two folders. The bare folder sends the plain request, and its `-orchestrate` sibling sends the same request through `/bossy:orchestrate` with the `Agent` and `Skill` tools allowed. The list of cases is the folders here; the last measured result per case is in `RESULTS.md`.

Each folder holds `case.yaml`, `prompt.md`, `scaffold.sh`, which builds the small repo the agent works in, and `graders/`, one file per check.

## History

The weekly bench adds one row per week to [HISTORY.md](HISTORY.md): the cost ratios, passes, the judgment floor and the `compare` verdict against last week.

## Rerun

From the repository root:

```
npm run bench
```

This prints the plan only: start model and effort, the cases, the number of agent runs and the cost cap. Nothing runs yet. To run it:

```
npm run bench -- --yes
```

Options: `--model` (default `claude-opus-5-5`), `--effort` (default `high`), `--runs` (default 3 per arm), `--jobs` (1 to 8 runs at once, default 1), `--arm both|bossy|bare|passive|bare-passive|interleaved|leads` (default `both`; `interleaved` is the [Real-repo arm](#real-repo-arm); `leads` runs bossy on Sonnet 5.5 against bare Opus 5.5 and bare Sonnet 5.5, all at `medium`; the run behind the main README headline also had bare Opus 5.5 at `xhigh`, see [RESULTS.md](RESULTS.md); `bossy` runs only the `-orchestrate` folders with `--ablation none`; `bare` runs only the cases tagged `bare` and keeps their runs without the plugin; `passive` runs the cases tagged `bare` with `--ablation none` and keeps their runs with the plugin; `bare-passive` runs the cases tagged `bare` and keeps both arms, see [Passive arm](#passive-arm)), `--case <glob>`, `--eval-dir` (default `evals-cost`), `--max-cost-usd` (default 10, which is also the most it accepts), `--max-minutes` (default 30, also the most), `--skill-effort` (only with `--arm bossy`: leaves `CLAUDE_CODE_EFFORT_LEVEL` unset so the lead runs at its model's default effort and the orchestrator sets each worker's, and records effort `skill`), `--keep-traces` (copies each used run's `trace.jsonl` to `traces/<case>-<n>.jsonl` and its workspace changes since the scaffold commit to `traces/<case>-<n>.diff` in the results folder before the temp dirs are removed), `--dry-run`.

Every run gets its own temporary `BOSSY_HOME` whose bossy mode is `off`, so your `~/.claude/bossy/mode` neither affects nor blocks the bench and is not changed.

It runs `claude plugin eval` with `--model` and `CLAUDE_CODE_EFFORT_LEVEL`, so both arms start on the same model and effort. When pooled files start the arms differently, the report header names each arm's start. Results land in `evals-cost/results/<UTC time>-<model>-<effort>/`: the eval's `aggregate-result.json`, and `usage.json` with tokens, time, cost, passes, lines added and removed, and the bossy lead's model per run. Then it prints the report and ends `MET` or `NOT MET`. The results folder is not committed; each published run's `usage.json` is copied to `evals-cost/data/<dir>.json`.

To print the report again, pool several runs or write the committed result file:

```
node scripts/bench.mjs report evals-cost/results/<dir>/usage.json [more usage.json] --markdown evals-cost/RESULTS.md
```

The header line names the start model and effort, and the model the bossy lead ran on. `/bossy:orchestrate` runs on the start model; in runs before 2026-12-15 it set its own.

## Cost warning

The run uses your own Claude account and costs model usage. The plan prints the number of runs before anything starts: with the defaults, 42 case folders x 2 arms x 3 runs = 252 agent runs, more than the $10 cap pays for. Half of them are waste you still pay for, because the eval runs each folder in both arms and the report uses only the bare case without bossy and the `-orchestrate` case with it. All runs count toward `--max-cost-usd`; if the cap stops the eval early (exit status 2), the report lists every case that matched `--case`, shows `no runs` for a case the cap left without runs, and says `NOT MET` with the reason `cost cap stopped the run`. A missing cost, time or trace shows `no data` and also gives `NOT MET`. Use `--arm bossy` (a rerun after only bossy's rules changed: a quarter of the cost, and the report then shows `no bare runs`), `--case <glob>` or `--runs <n>` to run less.

For a cheaper baseline, `--arm bare` runs only the 26 bare cases, for example `npm run bench -- --arm bare --model claude-sonnet-5-5 --effort medium` or `--model claude-opus-5-5 --effort medium`. The bench points the eval at a temporary copy of those cases with no plugin, so each case is one agent run per `--runs`, not two: 78 agent runs, all used. Pair the result with an existing bossy usage.json: `node scripts/bench.mjs report <bare usage.json> <bossy usage.json>`. It costs model usage too.

## Passive arm

`--arm passive` sends the plain prompts with bossy loaded and no `/bossy:orchestrate`, so its runs show what bossy changes in an ordinary session with no command, which is only any skill the session picks itself, since the run's mode is `off`, where the hooks do nothing: 21 cases x 3 runs = 63 agent runs, all used. Pair it with a saved bare `usage.json` of the same start model and effort instead of running bare again:

```
node scripts/bench.mjs report <bare usage.json> <passive usage.json>
```

The report pairs the runs by case name and refuses files whose case hashes differ. A usage file from before case hashes shows `Case versions unknown`; check with `git log` that the case's prompt, scaffold, graders and hidden tests did not change after that run. A passive report has no cost or reply-size rule: it is `MET` when no case passes in a smaller share of passive runs than bare runs and no figure is missing. The report compares bare against the arm of the last file that holds bossy or passive runs and leaves out the other arm, so the bare runs of an `--arm both` or `--arm bare-passive` file serve as a baseline too.

Without a saved baseline, `--arm bare-passive` runs the 21 bare cases in both arms, keeps the runs without the plugin as `bare` and those with it as `passive` (126 agent runs, all used) in one `usage.json`, and prints the passive report. Then `node scripts/bench.mjs report <bare-passive usage.json> <bossy usage.json>` sets its bare runs against the bossy runs.

## Real-repo arm

```
npm run bench -- --arm interleaved --runs 2
```

This prints the plan and the estimated cost; add `--yes` to run it. It runs the three `fastapi-*` tasks, the cases tagged `delegate`, on [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) at `cd83fc10ca20393e9ee50e3005e170c6929e047e`. The repo is vendored under `repos/` as an archive without images and lock files, checked against its sha256 by each scaffold, and built by `scripts/fetch-bench-repo.mjs`; a run needs no download and the workspace holds no upstream history.

- **Why these tasks**: they leave room to delegate. The archive holds 216 files with 2,922 lines of Python and 9,699 lines of TypeScript (7,857 outside the generated client), while the other cases build repos small enough for the lead to read itself. The tasks list the superuser-only endpoints, rename a function across the backend and its tests, and cap a title length in the backend model and two frontend forms.
- **Three arms**: `bare` sends the plain prompt; `control` sends it plus the line "Delegate file searches to a Haiku subagent." with `Agent` added to its allowed tools, which shows what one line of prompt does without bossy; `bossy` sends the `-orchestrate` sibling. All three arms run at `--effort`, so by default all are Opus 5.5 high; bare and control run without the plugin and bossy runs with it.
- **Interleaved**: per task and run the three arms start together, and the start order rotates per task.
- **2 runs per task**: weaker statistics than the 3 of the other cases, so read a small difference as noise.
- **Isolation**: each bench run makes its own `BOSSY_HOME` with mode `off`, and `claude plugin eval` runs each case in its own sealed home, so neither sees your bossy mode.
- **Stops**: past `--max-minutes`, or when an arm writes no `aggregate-result.json`, the bench keeps the finished groups of three in `usage.json` with the stop reason and reports `NOT MET`, as it does at the cost cap.
- **Time per run**: each case sets `execution.timeout_seconds: 600` in its `case.yaml`; the default cuts a run off at 300 s.
- **Cost**: `--max-cost-usd` (default 10) is checked before each group of three: none starts once the spend so far plus the dearest group so far would pass it. A task with no priced run yet is estimated from scaffold size, and the plan says so.

The report shows per task and arm the passes, cost, output tokens, time, lines changed, the lead's `Agent` calls and its calls of bossy scripts, then bossy/bare and control/bare cost as the geometric mean with a 95% bootstrap interval. It is `MET` when bossy costs at most 90% of bare, bossy passes at least as many runs as bare and no run or figure needed for that is missing; else `NOT MET` with the reasons.

## When a paid run happens

A change is judged by free checks alone. A paid run needs a major release or a changed claim in the README; the rule and its limits are in [CONTRIBUTING.md](../CONTRIBUTING.md#bench-rule).

## How the numbers are computed

- **Tokens**: from the last line of each run's trace, the input, output, cache read and cache write tokens of every model, subagents included. Senior tokens are the same sum over Opus models only.
- **Time**: the eval's `durationSeconds` per run.
- **Cost**: the eval's `costUsd` per run, at list prices. The report shows cost only as a percent saved, never as dollars.
- **Saved**: 1 minus the bossy mean divided by the bare mean, per case. The pooled line adds the per-case means first, so each case counts once whatever its run count. A negative saving prints as `x% more`.
- **Cost per passing run**: each arm's total cost over the complete cases divided by its passing runs, shown as a percent less or more for bossy.
- **Lines**: added and removed lines of each run's workspace diff against the scaffold commit, new files included; the report shows the median per case and arm, and `n/a` where a run has none recorded.
- **Largest worker reply**: the longest reply an `Agent` or `Task` call returned to the bossy lead, in characters divided by 4.

The report also prints one extra block: per case the median of its runs in each arm, the bossy/bare ratio, and over all cases the geometric mean of the ratios with a 95% bootstrap interval (seeded, so the output is stable), for cost, total tokens, output tokens, turns and time. It does not change the table or the verdict. A ratio below 1 means bossy used less.

The verdict is `MET` when pooled cost saved is at least 20%, no case passes in a smaller share of bossy runs than bare runs, and the largest worker reply is at most 2000 tokens. Else it is `NOT MET` with the reasons, and the command exits 1. Every run stays in.

## Limits

- With `--jobs` above 1 the runs share one rate limit and one machine, so the time column is less exact and the cost cap can be passed by the runs in flight; use the default for a time claim.
- 21 cases, 3 runs per arm by default, most tasks up to a few files.
- The bench sets `CLAUDE_CODE_EFFORT_LEVEL` for the whole eval. That variable overrides the effort the orchestrator gives a worker, as the Claude Code docs on subagents state. So the bossy arm runs at the bench's effort, not the effort bossy picks. `--skill-effort` leaves it unset for a bossy-only run.
- `large-find-callers` asks a question over about 120 modules, and `large-rename-option` renames an option across 12 source files and the tests: the two cases where reading volume dominates.
- The author wrote the 21 tuning cases, so they may favour bossy. The 9 `heldout-*` cases come from real failed sessions; each `case.yaml` names its session date and failure in `why:`.
- These are our own runs on list prices, not your bill, and a case set this size can hide a loss on a task type we did not try.
- A cheaper run is not a better run, which is why the pass count sits next to the cost.
- Results of earlier bossy versions are not current claims; they are in [RESULTS-sonnet.md](RESULTS-sonnet.md) and [RESULTS.md](RESULTS.md).

## Held-out cases

The 9 `heldout-*` pairs are rebuilt from failures in real sessions, each with hidden tests in `hidden/` (score them with `node scripts/hidden-tests.mjs score <results dir>`). The bench skips them unless `--case` names them, for example `npm run bench -- --yes --case 'heldout-*'`. Their plain cases carry the tag `heldout-bare`, not `bare`.

`probe-*` pairs are one-off checks of a single rule. The bench skips them like the held-out cases, unless `--case` names them, their plain cases carry the tag `probe-bare`.

Compare saved `usage.json` files of two versions (free):

```
node scripts/bench.mjs compare --base <usage.json>... --candidate <usage.json>... [--arm bossy|passive|bare] [--cleared <case>...] [--markdown <file>]
```

It prints the per-case table and one last line, on cost per passing run, candidate over base (geometric mean of the per-case ratios, 95% bootstrap interval over cases):

- `VERDICT: WORSE`: a case passes in a smaller share of runs, or the interval lies wholly above 1, or the sign test favours the base (at least 6 decisive cases, exact two-sided p < 0.05).
- `VERDICT: BEATS`: not worse, and the interval lies wholly below 1 or the sign test favours the candidate (same threshold).
- `VERDICT: NOT WORSE`: anything else.

`compare` exits 2 when case hashes differ, but the hashes do not show a changed bossy.

## Add a case

Name the bossy sibling the bare case name plus `-orchestrate`, in both the folder and `name:`: the report pairs the two cases by that suffix.

1. Copy a bare folder and its `-orchestrate` sibling, and give both a new name, in `name:` in `case.yaml` too.
2. Write the request in both `prompt.md` files. Only the bare case's `tags` holds `bare`. The sibling starts with `/bossy:orchestrate` and allows `Agent` and `Skill`.
3. Make `scaffold.sh` build the starting repo, and add a `solution.sh` that solves the task.
4. Put one check per file in `graders/`. `tests/eval-cases.test.mjs` checks the case and its `solution.sh`.
5. Open a pull request; `npm test` checks the case without a model, so a new case gets no paid run of its own.
