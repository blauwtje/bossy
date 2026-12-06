# Cost evals

These cases make the cost table in the [main README](../README.md#per-case). Rerun them on your own account and check the numbers yourself.

## The cases

Four tasks, each in two folders. The bare folder sends the plain request, and its `-orchestrate` sibling sends the same request through `/bossy:orchestrate` with the `Agent` and `Skill` tools allowed.

| Case | Request | Graders |
|---|---|---|
| [build-dependent-tests](build-dependent-tests/prompt.md) / [-orchestrate](build-dependent-tests-orchestrate/prompt.md) | Run the plan in `docs/specs/price-format.md`. The plan's proof covers `price()` only, and the invoice `total()` depends on it. | price fixed, invoice fixed, dependent tests fixed, committed |
| [small-importer-skip](small-importer-skip/prompt.md) / [-orchestrate](small-importer-skip-orchestrate/prompt.md) | Make the importer skip rows that have an empty id column. | checks the id, skips and tests pass |
| [small-quote-style](small-quote-style/prompt.md) / [-orchestrate](small-quote-style-orchestrate/prompt.md) | Use single quotes in `src/format.js`. | no double quotes, apostrophe kept, tests pass |
| [small-rename](small-rename/prompt.md) / [-orchestrate](small-rename-orchestrate/prompt.md) | Rename the function `calcTotal` to `orderTotal` everywhere. | `orderTotal` defined, old name gone from cart, checkout and test |

Each folder holds `case.yaml`, `prompt.md`, `scaffold.sh`, which builds the small repo the agent works in, and `graders/`, one file per check.

## Rerun

From the repository root, run all eight cases, three runs per arm:

```
claude plugin eval . --eval-dir evals-cost --scaffold --trust-plugin --no-publish --max-cost-usd 10 --allow-tools Bash Edit Write
```

Results land in `evals-cost/results/<timestamp>/aggregate-result.json`. Make the per-case table from one or more of those files:

```
node scripts/cost-report.mjs evals-cost/results/<timestamp>/aggregate-result.json
```

For each task it prints the bare runs of the bare case and the bossy runs of the `-orchestrate` case: runs, mean, min and max cost, and passes per grader. It ends `MET` when the bossy mean is at most 0.8 times the bare mean, every bossy run is cheaper than every bare run and no grader passes fewer bossy runs, else `NOT MET` with the reasons.

## Cost warning

The command runs 8 cases x 2 arms x 3 runs = 48 runs, and only half are used by the report (bare case without bossy, `-orchestrate` case with bossy). All 48 count toward `--max-cost-usd`; if the cap stops the run early, the report says `NOT MET`. Raise the cap or run one case with `--eval-dir` pointing at a folder holding just that pair.

The run uses your own Claude account and costs model usage. `--max-cost-usd 10` stops it at $10 and reports partial results. Use `--case <glob>` to run one case, or `--runs <n>` to change the runs per arm.

## How cost is computed

Each run's cost is the `costUsd` the eval reports for that run, at list prices. The table shows the mean cost per run, bare against bossy. Every run stays in.

## Limits

- 4 small cases, 3 runs per arm. Larger tasks are not measured.
- The author wrote the cases, so they may favour bossy.
- Claude Code only.

## Add a case

Name the bossy sibling the bare case name plus `-orchestrate`, in both the folder and `name:`: `cost-report.mjs` pairs the two cases by that suffix.

1. Copy a bare folder and its `-orchestrate` sibling, and give both a new name, in `name:` in `case.yaml` too.
2. Write the request in both `prompt.md` files. The sibling starts with `/bossy:orchestrate` and allows `Agent` and `Skill`.
3. Make `scaffold.sh` build the starting repo.
4. Put one check per file in `graders/`.
5. Rerun with `--case <name>*` and open a pull request with the `cost-report.mjs` output.
