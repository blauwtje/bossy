# Contributing

## Set up

You need Node 22 or newer and `bash` on `PATH`.

A GitHub marketplace from `blauwtje/exo` installs a cache copy, live only after a release; `claude --plugin-dir <your clone>` runs the working tree. A local marketplace whose `marketplace.json` sets `"source": "./"` loads in place, and an edit is live after `/reload-plugins`.

## Codemap

- `BASE.md` and `CODE.md`: the shared and the code rules.
- `skills/`: one folder per skill, with `references/` for a long layout.
- `agents/`: the agent prompts.
- `scripts/`: `verify.mjs`, which runs `checks/`, the release scripts `bump.mjs`, `release-notes.mjs` and `release-pending.mjs`, and `lib/` helpers.
- `tests/` and `evals/`: the tests and the eval cases; eval runs write to the ignored `evals/results/`.
- `docs/`: gitignored; `exo:spec` writes `docs/specs/`, `exo:search` `docs/research/`.

## Checks

| Command | What it runs |
|---|---|
| `npm run check` | The commit gate: `npm test`, then `node scripts/verify.mjs`, ending `SUMMARY PASS=n FAIL=n WARN=n UNRUN=n`. |
| `npm run validate:static` | The static checks: `claude plugin validate --strict`, frontmatter, local Markdown links, skill size, JavaScript syntax, invisible Unicode, personal paths, unused exports and comment lines in scripts and tests, and a test per script. |
| `npm test` | The tests. |
| `claude plugin eval . --scaffold --trust-plugin --no-publish --max-cost-usd 10 --allow-tools Bash Edit Write` | The eval cases, three runs each with and without exo, scored as `WITH`, `W/OUT` and `Δ`. It costs model usage. |

## The standard

The standard has two layers:

- **Mechanics, checked.** The `plugin shape` check fails a skill that does not open with a `#` title and a bold rule, holds no example in a code block, does not read `${CLAUDE_PLUGIN_ROOT}/BASE.md` or leaves a reference file unlinked; an agent with no title or report example; a README that does not link every skill, agent and output style; and a script outside `scripts/` and `tests/`. The frontmatter and size checks hold the 35-word description and 500-line limits.
- **Voice, reviewed.** `.claude/CLAUDE.md` says when.

## Hooks

exo ships no hooks. Encode a rule as a check in `scripts/checks/`, a test or a script first; add a hook only when none can, for mechanical work, and delete the instruction it replaces in the same change.

## Editing a skill

A skill is `skills/<name>/SKILL.md`, plus `references/*.md` for a long layout. Its frontmatter keeps `name`, `description`, `argument-hint`, `model` and `effort` where needed.

A skill reads like a page from an experienced engineer:

- `# Title`, then one second-person paragraph that opens with the skill's rule in bold and says why it holds.
- Sections named after parts of the job, such as `## Find the cause`, not `## Steps`.
- An `## Excuses` table (You think, Do instead) where a shortcut tempts, and a `## When stuck` table (Situation, Do) where work can stall.
- One example in a code block: a report, a file layout, or a Good and Bad pair.
- A `Next:` line naming the skill that usually follows, when one does.
- A reason only where a rule is not obvious, and no rule `BASE.md` states.
- Full sentences with one idea each.

The `skill size` check enforces:

- Rule 4: a skill file holds at most 500 lines. `references/` files do not count.
- Rule 5: a skill folder holds only `.md` files, and its text names no file ending in `.mjs`, `.cjs`, `.js`, `.ts`, `.py`, `.sh`, `.bash`, `.rb`, `.go` or `.ps1`. Commands such as `git`, `gh`, `rg` and `curl` stay allowed.

A description holds at most 35 words, names the words the user says, and keeps a `Use when ` clause and, next to a close neighbour skill, a `Not for` clause. Review enforces the clauses.

A skill whose work leaves the machine (a push, pull request or merge) runs only on the authorization its body names.

## How a skill dispatches work

- `builder` and `researcher` are plugin agents under `agents/`, because an agent file fixes tools, model, effort and turn limit. The lead sends one fresh agent per job with file paths in the prompt; parallel jobs share no file.
- A subagent takes its model and effort from its agent file. A dispatch passes `model` or `effort` only where a skill says so, such as the second attempt in `build`.

## Releasing

Monday 06:00 UTC a scheduled run cuts a release when `## Unreleased` holds an entry, and `gh workflow run release.yml` (optionally with `-f level=patch|minor|major`) cuts one sooner. A scheduled run uses level `auto`, read off `## Unreleased`. `.github/workflows/release.yml` runs on `main`. With an entry (`npm run release-pending`) it runs `npm run check` and `npm run bump`, commits `chore(release): <version>`, tags `v<version>`, pushes both and publishes the GitHub Release from `npm run release-notes`.

A change the user should read first gets at most three bold sentences under `### Highlights` in `## Unreleased`. Write Highlights in the commit that records the change, not in a release commit. The release push uses `GITHUB_TOKEN` and starts no workflow. After a release, `claude plugin marketplace update blauwtje` and `claude plugin update exo@blauwtje` install it locally.
