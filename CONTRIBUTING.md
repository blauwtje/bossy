# Contributing

## Set up

You need Node 22 or newer and `bash` on `PATH`.

A GitHub marketplace from `blauwtje/exo` installs a cache copy, live only after a release; `claude --plugin-dir <your clone>` runs the working tree. A local marketplace whose `marketplace.json` sets `"source": "./"` loads in place, and an edit is live after `/reload-plugins`.

## Codemap

- `rules/core.md`: the core rules that `/exo:setup` installs for every session.
- `BASE.md` and `CODE.md`: the shared and the code rules, loaded by each skill except `setup` and by the skill `rules`.
- `hooks/`: the one PostToolUse hook, `em-dash.sh`, which shows Claude each em-dash added since the last commit.
- `skills/`: one folder per skill, with `references/` for a long layout.
- `agents/`: the agent prompts.
- `scripts/`: `verify.mjs`, which runs `checks/`, and `lib/` helpers.
- `scripts/rules.mjs` prints the rules and installs the core file. `route-memory.mjs` keeps the orchestrator's outcome log. `bump.mjs`, `release-notes.mjs` and `release-pending.mjs` are the release scripts.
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
- **Check before text.** Encode a rule as a check in `scripts/checks/`, a test or a script first, and delete its text. Lauren Tan: "If the fix is structural, only use the structural fix. The instruction is the symptom."
- **A hook is a check.** Add a hook only when no check, test or script can, for mechanical work. Delete the instruction it replaces in the same change. A hook never puts text in the session.
- **A message says the fix.** A failing check says what to do instead. OpenAI: "why" and "how to fix" in every message.
- **Text earns its place.** Rule text that stays proves its worth with an eval with and without it. Lauren Tan: "prove empirically what text actually earns its context window".
- **A repeated correction becomes a check.** When a correction repeats, make it a check or a design choice, not one more line of text.
- **A thin global layer.** exo ships only what must hold in every repo. Hard enforcement belongs in the repo, with its lint, formatter and CI.
- **A cleanup pass before the commit.** Before a commit, an agent that did not write the diff cleans out slop, needless comments and defensive code.
- **Generated code gets a review.** Treat generated code as if a weaker model wrote it. Review and improve it before the merge, and rewrite it where that makes it better.
- **Simple code, deep modules.** Write simple code: few layers, no guard for a case that cannot happen, much behaviour behind a small interface. `CODE.md` holds the detail.
- **exo's own choices.** The sources do not agree on comments and em-dashes, so exo's rules on them are its own choices.

## Hooks

exo ships one hook, `hooks/em-dash.sh`, which runs after each Edit or Write. It exits 2 with each em-dash line added since the last commit. When git cannot say which were added, it lists every one.

Rules do not load through a hook. `/exo:setup` runs `scripts/rules.mjs setup`, which installs `rules/core.md` in the user rules folder. Each skill except `setup` ends with a line that runs `scripts/rules.mjs`, which prints the core rules, `BASE.md` and `CODE.md`. The `builder`, `checker` and `researcher` preload the skill `rules`, which holds that line.

## Editing a skill

A skill is `skills/<name>/SKILL.md`, plus `references/*.md` for a long layout. Its frontmatter keeps `name`, `description`, `argument-hint`, `model`, `effort`, `allowed-tools`, `user-invocable` and `disable-model-invocation` where needed; `.claude/CLAUDE.md` says when a skill is user-only.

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
