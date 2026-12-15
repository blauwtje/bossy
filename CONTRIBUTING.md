# Contributing

## Set up

You need Node 22 or newer and `bash` on `PATH`.

A GitHub marketplace from `blauwtje/bossy` installs a cache copy, live only after a release; `claude --plugin-dir <your clone>` runs the working tree. A local marketplace whose `marketplace.json` sets `"source": "./"` loads in place, and an edit is live after `/reload-plugins`.

## Codemap

- `agents/`: the five routing agents, `orchestrator`, `builder`, `checker`, `reviewer` and `researcher`.
- `skills/`: `spec`, `build`, `orchestrate`, `gain` and `bossy` (the mode).
- `hooks/` and `scripts/`: `hooks/hooks.json` registers 2 hooks, which do nothing in mode `off`: `PreToolUse` `Bash|Agent` runs `scripts/hooks/pre-tool.mjs` (subagent timeout cap, agent guard and trimming of noisy command output) and `UserPromptSubmit` runs `scripts/hooks/route-correction.mjs`; `verify.mjs` runs `checks/` and `lib/` helpers; the `plugin-hooks` check fails a hook timeout over 600 seconds.
- `bin/bossy` is the one command on the PATH: `bossy <command>` runs `scripts/<command>.mjs`, so skills and agents name no script path.
- `route-memory.mjs` keeps the orchestrator's outcome log. `hidden-tests.mjs` runs an eval case's hidden tests. `release.mjs` holds the release steps `bump`, `notes`, `start`, `tag` and `title`.
- `tests/`, `evals/` and `evals-cost/`: the tests and the eval cases; eval runs write to the ignored `evals/results/`.
- `claude plugin eval` leaves the plugin's `bin/` off the PATH, so start it as `PATH="$PWD/bin:$PATH" claude plugin eval .`; `npm run bench` does this itself.
- `docs/`: gitignored plans and research notes, except `docs/settings.md` and `docs/how-it-works.md`.

## Checks

| Command | What it runs |
|---|---|
| `npm run check` | The commit gate: `npm test`, then `node scripts/verify.mjs`, ending `SUMMARY PASS=n FAIL=n WARN=n UNRUN=n`. |
| `npm run validate:static` | Every check in `scripts/checks/` except the plugin version, text growth, always-loaded text and line length. |
| `npm test` | The tests. |
| `npm run bench` | Prints the plan and estimated cost to measure bossy against bare Claude Code on the cost cases; with `--yes` (see [Bench rule](#bench-rule)) it runs them and prints tokens, time and cost saved and passes. It costs model usage. |

## Bench rule

- A change is checked for free: `npm run check`, a replay of saved traces and fixtures without a model (the tests, `bench.mjs report`, `regrade` and `compare`), and the prompt size: the `always-loaded text` check fails when skill and agent descriptions grow without a new `## Unreleased` line with `always-loaded: <reason>`.
- The `line length` check fails three things in agent, skill and `.claude` markdown outside code blocks and tables: an indented line that is not a list item (wrapped), a list item starting with a lowercase letter after a list item or indented line (lowercase), and a new line of 40 words or more outside inline code. The `text growth` check counts net words, not lines.
- A paid bench runs once a week, on the maintainer's machine before that week's release, since CI holds no model key: `npm run bench -- --arm leads --yes` plus the `orchestrate-judgment-direct-*` cases once each, at most $10 and 30 minutes. It also runs for a major release, or when a cost claim in the README changes. Add the week's row to [evals-cost/HISTORY.md](evals-cost/HISTORY.md).
- A paid run costs at most $10 at list price and takes at most 30 minutes: `npm run bench -- --arm interleaved --runs 2`, which runs its own bare and control arms (see [Real-repo arm](evals-cost/README.md#real-repo-arm)). When the printed estimate is above $10, drop to 2 tasks with `--case` and keep the control arm. A claim about the Sonnet lead uses `npm run bench -- --arm leads` instead: bossy on a Sonnet 5.5 session at its default effort `medium`, with no `CLAUDE_CODE_EFFORT_LEVEL`, against bare Opus 5.5 `medium` and bare Sonnet 5.5 `medium`, 3 runs of each task tagged `delegate`; above $10, drop tasks with `--case` and keep every arm.
- The bench runs nothing until `--yes`: without it, it prints the plan and the estimated cost.

## The standard

- **Mechanics, checked.** The checks in `scripts/checks/` fail an agent, README or script that breaks the shape, size or frontmatter rules, and name the rule.
- **Check before text.** Encode a rule as a check in `scripts/checks/`, a plugin hook in `hooks/hooks.json` (`scripts/hooks/`), a test or a script first, and delete its text. (Plugin skill frontmatter forbids `hooks:` so hooks stay centralized in `hooks/hooks.json`.)
- **A message says the fix.** A failing check says what to do instead. OpenAI: "why" and "how to fix" in every message.
- **Text earns its place.** Rule text that stays proves its worth with an eval with and without it.
- **A repeated correction becomes a check.** When a correction repeats, make it a check or a design choice, not one more line of text.
- **A thin global layer.** bossy ships only what must hold in every repo. Hard enforcement belongs in the repo, with its lint, formatter and CI.

## Dispatch

- `builder`, `researcher`, `checker` and `reviewer` are plugin agents under `agents/`, because an agent file fixes tools, model, effort and turn limit. The lead sends one fresh agent per job with file paths in the prompt; parallel jobs share no file.
- A subagent takes its model and effort from its agent file.
- A skill sets no `model` or `effort`: both apply for one turn, and a model switch rereads the history uncached; the `YAML frontmatter` check fails both.
- The orchestrator passes `model` and `effort` on every call, from `bossy route` for build and diagnose jobs, from `bossy diff-scope` for the reviewer and from `bossy route-memory pick` for the others.

## Releasing

A release is cut when the maintainer decides, with `gh workflow run release.yml`. Inputs: `-f level=auto|patch|minor|major` (default `auto`, read off `## Unreleased`) and `-f summary="<one line>"` (optional, at most 60 characters). The run is on `main`. It refuses an empty `## Unreleased` and a tag that exists (`npm run release -- start` and `tag`). Then it runs `npm run check` and `npm run release -- bump`, commits `chore(release): <version>`, tags `v<version>` and pushes both. It publishes the GitHub Release `v<version>` (plus `: <summary>`) from `npm run release -- notes`. The quality run shows how many entries `## Unreleased` holds in its job summary.

`auto` raises the major for a line that starts with `Breaking:`, the minor for `### Added` or `### Removed`, and else the patch.

A release skips the numbers in `RETIRED_VERSIONS`, used before the restart: Claude Code keeps the files of such a number in its cache and would run the old ones.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`. Write Highlights in the commit that records the change, not in a release commit. The release push uses `GITHUB_TOKEN` and starts no workflow.

## Conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
