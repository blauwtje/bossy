# Contributing

## Set up

You need Node 22 or newer and `bash` on `PATH`.

A GitHub marketplace from `blauwtje/exo` installs a cache copy, live only after a release; `claude --plugin-dir <your clone>` runs the working tree. A local marketplace whose `marketplace.json` sets `"source": "./"` loads in place, and an edit is live after `/reload-plugins`.

## Codemap

- `BASE.md` and `CODE.md`: the shared and the code rules.
- `hooks/`: the SessionStart and SubagentStart hooks that give `BASE.md` and `CODE.md` to the session and to each exo subagent. The PostToolUse hook `em-dash.sh` shows Claude each em-dash added since the last commit.
- `skills/`: one folder per skill, with `references/` for a long layout.
- `agents/`: the agent prompts.
- `scripts/`: `verify.mjs`, which runs `checks/`, `route-memory.mjs`, which keeps the orchestrator's outcome log, the release scripts `bump.mjs`, `release-notes.mjs` and `release-pending.mjs`, and `lib/` helpers.
- `tests/` and `evals/`: the tests and the eval cases; eval runs write to the ignored `evals/results/`.
- `docs/`: gitignored; `exo:spec` writes `docs/specs/`, `exo:search` `docs/research/`.

## Checks

| Command | What it runs |
|---|---|
| `npm run check` | The commit gate: `npm test`, then `node scripts/verify.mjs`, ending `SUMMARY PASS=n FAIL=n WARN=n UNRUN=n`. |
| `npm run validate:static` | Every check in `scripts/checks/` except the plugin version. |
| `npm test` | The tests. |
| `claude plugin eval . --scaffold --trust-plugin --no-publish --max-cost-usd 10 --allow-tools Bash Edit Write` | The eval cases, three runs each with and without exo, scored as `WITH`, `W/OUT` and `Δ`. It costs model usage. |

## The standard

- **Mechanics, checked.** The checks in `scripts/checks/` fail a skill, agent, README or script that breaks the shape, size or frontmatter rules, and name the rule.
- **Voice, reviewed.** `.claude/CLAUDE.md` says when.

## Hooks

exo ships three hooks. Two put `BASE.md` and `CODE.md` in context: one at startup, `/clear` and compaction, and one when a `builder`, `checker` or `researcher` starts. The third, `hooks/em-dash.sh`, runs after each Edit or Write. It exits 2 with each em-dash line added since the last commit. When git cannot say which were added, it lists every one. Encode a rule as a check in `scripts/checks/`, a test or a script first. Add a hook only when none can, for mechanical work, and delete the instruction it replaces in the same change.

## Editing a skill

A skill is `skills/<name>/SKILL.md`, plus `references/*.md` for a long layout. Its frontmatter keeps `name`, `description`, `argument-hint`, `model`, `effort` and `disable-model-invocation` where needed; `.claude/CLAUDE.md` says when a skill is user-only.

A skill reads like a page from an experienced engineer:

- `# Title`, then one second-person paragraph that opens with the skill's rule in bold and says why it holds.
- Sections named after parts of the job, such as `## Find the cause`, not `## Steps`.
- A `## When stuck` table (Situation, Do) where work can stall.
- One example in a code block: a report, a file layout, or a Good and Bad pair.
- A `Next:` line naming the skill that usually follows, when one does.
- A reason only where a rule is not obvious, and no rule `BASE.md` states.
- Full sentences with one idea each.

A description names the words the user says, a `Use when ` clause and, next to a close neighbour skill, a `Not for` clause. Review enforces them.

A skill whose work leaves the machine (a push, pull request or merge) runs only on the authorization its body names.

## How a skill dispatches work

- `builder`, `researcher` and `checker` are plugin agents under `agents/`, because an agent file fixes tools, model, effort and turn limit. The lead sends one fresh agent per job with file paths in the prompt; parallel jobs share no file.
- A subagent takes its model and effort from its agent file. A skill's dispatch passes `model` or `effort` only where the skill says so, such as the second attempt in `build`.
- The orchestrator passes `model` and `effort` on every call, from `route-memory.mjs pick`, or else the start table in `agents/orchestrator.md`.

## Releasing

Monday 06:00 UTC a scheduled run cuts a release when `## Unreleased` holds an entry. `gh workflow run release.yml` (optionally with `-f level=patch|minor|major`) cuts one sooner. A scheduled run uses level `auto`, read off `## Unreleased`. `.github/workflows/release.yml` runs on `main`. With an entry (`npm run release-pending`) it runs `npm run check` and `npm run bump`. Then it commits `chore(release): <version>`, tags `v<version>` and pushes both. It publishes the GitHub Release from `npm run release-notes`.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`. Write Highlights in the commit that records the change, not in a release commit. The release push uses `GITHUB_TOKEN` and starts no workflow. After a release, `claude plugin marketplace update blauwtje` and `claude plugin update exo@blauwtje` install it locally.
