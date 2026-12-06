# Contributing

## Set up

You need Node 22 or newer and `bash` on `PATH`.

A GitHub marketplace from `blauwtje/bossy` installs a cache copy, live only after a release; `claude --plugin-dir <your clone>` runs the working tree. A local marketplace whose `marketplace.json` sets `"source": "./"` loads in place, and an edit is live after `/reload-plugins`.

## Codemap

- `agents/`: the four routing agents, `orchestrator`, `builder`, `checker` and `researcher`.
- `skills/`: `spec` and `build`. `rules/`: `rules/BASE.md` and `rules/CODE.md`, which both skills load.
- `scripts/`: `verify.mjs`, which runs `checks/`, and `lib/` helpers.
- `route-memory.mjs` keeps the orchestrator's outcome log. `hidden-tests.mjs` runs an eval case's hidden tests. `release.mjs` holds the release steps `bump`, `notes`, `pending`, `start`, `tag` and `title`.
- `tests/`, `evals/` and `evals-cost/`: the tests and the eval cases; eval runs write to the ignored `evals/results/`.
- `docs/`: gitignored; plans and research notes.

## Checks

| Command | What it runs |
|---|---|
| `npm run check` | The commit gate: `npm test`, then `node scripts/verify.mjs`, ending `SUMMARY PASS=n FAIL=n WARN=n UNRUN=n`. |
| `npm run validate:static` | Every check in `scripts/checks/` except the plugin version. |
| `npm test` | The tests. |
| `claude plugin eval . --scaffold --trust-plugin --no-publish --max-cost-usd 10 --allow-tools Bash Edit Write` | The eval cases, three runs each with and without bossy, scored as `WITH`, `W/OUT` and `Δ`. It costs model usage. |

## The standard

- **Mechanics, checked.** The checks in `scripts/checks/` fail an agent, README or script that breaks the shape, size or frontmatter rules, and name the rule.
- **Voice, reviewed.** `.claude/CLAUDE.md` says when.
- **Check before text.** Encode a rule as a check in `scripts/checks/`, a test or a script first, and delete its text. Lauren Tan: "If the fix is structural, only use the structural fix. The instruction is the symptom."
- **A message says the fix.** A failing check says what to do instead. OpenAI: "why" and "how to fix" in every message.
- **Text earns its place.** Rule text that stays proves its worth with an eval with and without it. Lauren Tan: "prove empirically what text actually earns its context window".
- **A repeated correction becomes a check.** When a correction repeats, make it a check or a design choice, not one more line of text.
- **A thin global layer.** bossy ships only what must hold in every repo. Hard enforcement belongs in the repo, with its lint, formatter and CI.
- **A cleanup pass before the commit.** Before a commit, an agent that did not write the diff cleans out slop, needless comments and defensive code.
- **Generated code gets a review.** Treat generated code as if a weaker model wrote it. Review and improve it before the merge, and rewrite it where that makes it better.
- **Simple code, deep modules.** Write simple code: few layers, no guard for a case that cannot happen, much behaviour behind a small interface.

## Dispatch

- `builder`, `researcher` and `checker` are plugin agents under `agents/`, because an agent file fixes tools, model, effort and turn limit. The lead sends one fresh agent per job with file paths in the prompt; parallel jobs share no file.
- A subagent takes its model and effort from its agent file.
- The orchestrator passes `model` and `effort` on every call, from `route-memory.mjs pick`, or else the start table in `agents/orchestrator.md`.
- bossy ships the skills `spec` and `build`, the rules they read in `rules/` (`rules/BASE.md`, `rules/CODE.md`) and no hooks; the other skills stay in the user's own `~/.claude`, and the agents carry the proof rules they act on.

## Releasing

A release is cut when the maintainer decides, with `gh workflow run release.yml`. Inputs: `-f level=auto|patch|minor|major` (default `auto`, read off `## Unreleased`) and `-f summary="<one line>"` (optional, at most 60 characters). The run is on `main`. It refuses an empty `## Unreleased` and a tag that exists (`npm run release -- start` and `tag`). Then it runs `npm run check` and `npm run release -- bump`, commits `chore(release): <version>`, tags `v<version>` and pushes both. It publishes the GitHub Release `v<version>` (plus `: <summary>`) from `npm run release -- notes`. The quality run shows how many entries `## Unreleased` holds in its job summary.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`. Write Highlights in the commit that records the change, not in a release commit. The release push uses `GITHUB_TOKEN` and starts no workflow.

## Conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
