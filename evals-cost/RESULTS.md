Start: claude-opus-5-5 high in both arms. bossy lead: claude-sonnet-5-5. 18 cases, bare 3, bossy 6 runs per case, 2026-12-06, 2026-12-07, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 32% more | 100% saved | 5% saved | 34% saved | 3 of 3 | 6 of 6 | 0 |
| add-email-validation | 14% more | 100% saved | 27% saved | 44% saved | 3 of 3 | 6 of 6 | 0 |
| add-json-flag | 29% more | 100% saved | 16% saved | 36% saved | 1 of 3 | 6 of 6 | 0 |
| build-dependent-tests | 52% more | 100% saved | 4% saved | 37% saved | 3 of 3 | 6 of 6 | 0 |
| change-config-default | 21% more | 100% saved | 20% saved | 40% saved | 3 of 3 | 6 of 6 | 0 |
| extract-helper | 24% more | 100% saved | 2% more | 36% saved | 3 of 3 | 6 of 6 | 0 |
| find-and-answer | 38% more | 100% saved | 16% more | 35% saved | 3 of 3 | 6 of 6 | 541 |
| fix-pagination-bug | 119% more | 3% saved | 211% more | 48% more | 3 of 3 | 6 of 6 | 708 |
| fix-sort-diagnosis | 34% more | 35% saved | 14% more | 9% more | 2 of 3 | 6 of 6 | 676 |
| large-find-callers | 31% saved | 100% saved | 35% saved | 58% saved | 3 of 3 | 6 of 6 | 0 |
| large-rename-option | 14% saved | 100% saved | 41% saved | 48% saved | 3 of 3 | 6 of 6 | 0 |
| small-dead-export | 26% more | 100% saved | 1% more | 38% saved | 3 of 3 | 6 of 6 | 0 |
| small-default-param | 62% more | 100% saved | 5% more | 33% saved | 3 of 3 | 6 of 6 | 0 |
| small-docs-update | 33% more | 100% saved | 11% saved | 38% saved | 3 of 3 | 6 of 6 | 0 |
| small-importer-skip | 21% more | 100% saved | 32% saved | 44% saved | 3 of 3 | 6 of 6 | 0 |
| small-quote-style | 53% more | 100% saved | 16% more | 31% saved | 0 of 3 | 4 of 6 | 0 |
| small-rename | 39% more | 100% saved | 39% more | 27% saved | 3 of 3 | 6 of 6 | 0 |
| small-typo-message | 25% more | 100% saved | 9% saved | 32% saved | 3 of 3 | 6 of 6 | 0 |
| pooled | 29% more | 91% saved | 1% saved | 32% saved | 48 of 54 | 106 of 108 | 708 |

Cost per passing run: bossy 38% less than bare

Failed runs, from each run's graders: bare Opus 5.5 high failed 6 of 54. In 5 no passing test run was seen after the edit (add-json-flag 2, fix-sort-diagnosis 1, small-quote-style 2), and in 1 the code was wrong (small-quote-style left double quotes). bossy failed 2 of 108, both small-quote-style runs from 2026-12-07 that left double quotes.

Two bossy runs: the bossy arm pools two runs of all 18 cases, 3 runs per case each, on 2026-12-06 and 2026-12-07, both on Claude Code 2.1.337. The second run had `effort: medium` in the orchestrate skill, which the bench's CLAUDE_CODE_EFFORT_LEVEL=high overrides (see Limits), so both ran the same setup. The second cost 1.006x the first, 95% bootstrap interval [0.981, 1.032] (geometric mean of per-case median ratios, seed 1, 10000 resamples), with per-case ratios from 0.89x to 1.14x: the noise between two equal runs.

Limits: the bench sets CLAUDE_CODE_EFFORT_LEVEL for the whole eval. In Claude Code 2.1.337 that variable overrides a skill's `effort`, and by the same code path probably the effort the orchestrator gives a worker. No trace records the level, so this comes from reading Claude Code's code, not from a run. The bossy arm therefore ran the lead, and probably the workers, at the bench's effort instead of the effort bossy picks. `--skill-effort` leaves the variable unset for a bossy-only run.

Against bare Sonnet 5.5 medium (RESULTS-sonnet.md, 3 runs per arm): bossy cost 64% more and handled 68% more tokens. Over both pooled bossy runs above, bossy showed a passing test run after the edit in all 90 runs whose case checks for one (15 cases); bare Sonnet missed only that check in 20 of 54 runs.

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.158 / 0.107 = 0.67x | 99800 / 140000 = 1.41x | 1880 / 2630 = 1.40x | 5 / 15 = 3.00x | 19 / 20 = 1.05x |
| add-email-validation | 0.18 / 0.1 = 0.56x | 122000 / 139000 = 1.14x | 2500 / 2160 = 0.86x | 11 / 13 = 1.18x | 26 / 18.5 = 0.71x |
| add-json-flag | 0.16 / 0.103 = 0.64x | 121000 / 142000 = 1.17x | 1510 / 2100 = 1.39x | 6 / 17.5 = 2.92x | 22 / 17.5 = 0.80x |
| build-dependent-tests | 0.148 / 0.092 = 0.62x | 97900 / 154000 = 1.57x | 1490 / 1710 = 1.15x | 6 / 11 = 1.83x | 22 / 21 = 0.95x |
| change-config-default | 0.176 / 0.105 = 0.60x | 105000 / 133000 = 1.27x | 2150 / 2290 = 1.06x | 16 / 16.5 = 1.03x | 23 / 18 = 0.78x |
| extract-helper | 0.155 / 0.0933 = 0.60x | 120000 / 138000 = 1.15x | 1470 / 1730 = 1.18x | 11 / 13 = 1.18x | 16 / 15 = 0.94x |
| find-and-answer | 0.121 / 0.078 = 0.64x | 74600 / 88700 = 1.19x | 1010 / 1130 = 1.11x | 5 / 7 = 1.40x | 12 / 10.5 = 0.88x |
| fix-pagination-bug | 0.12 / 0.179 = 1.49x | 75700 / 158000 = 2.09x | 760 / 3060 = 4.03x | 5 / 4 = 0.80x | 11 / 34.5 = 3.14x |
| fix-sort-diagnosis | 0.172 / 0.196 = 1.14x | 139000 / 174000 = 1.26x | 2190 / 4020 = 1.83x | 8 / 4 = 0.50x | 35 / 44.5 = 1.27x |
| large-find-callers | 0.176 / 0.0754 = 0.43x | 112000 / 87200 = 0.78x | 1280 / 1050 = 0.83x | 6 / 4 = 0.67x | 17 / 10.5 = 0.62x |
| large-rename-option | 0.164 / 0.0782 = 0.48x | 122000 / 90800 = 0.74x | 1470 / 886 = 0.60x | 7 / 5 = 0.71x | 23 / 12 = 0.52x |
| small-dead-export | 0.129 / 0.0845 = 0.66x | 95100 / 133000 = 1.40x | 923 / 1210 = 1.31x | 8 / 11 = 1.38x | 11 / 12.5 = 1.14x |
| small-default-param | 0.118 / 0.0792 = 0.67x | 74700 / 130000 = 1.75x | 796 / 1000 = 1.26x | 7 / 10 = 1.43x | 11 / 11.5 = 1.05x |
| small-docs-update | 0.155 / 0.0986 = 0.63x | 98700 / 141000 = 1.43x | 1810 / 1990 = 1.10x | 11 / 14 = 1.27x | 18 / 17 = 0.94x |
| small-importer-skip | 0.158 / 0.0882 = 0.56x | 118000 / 135000 = 1.14x | 1770 / 1430 = 0.81x | 9 / 10 = 1.11x | 21 / 14 = 0.67x |
| small-quote-style | 0.0999 / 0.0801 = 0.80x | 54800 / 130000 = 2.37x | 505 / 1100 = 2.18x | 3 / 9.5 = 3.17x | 8 / 11 = 1.38x |
| small-rename | 0.118 / 0.0869 = 0.74x | 93200 / 133000 = 1.43x | 656 / 1470 = 2.24x | 5 / 12 = 2.40x | 10 / 14.5 = 1.45x |
| small-typo-message | 0.12 / 0.0842 = 0.70x | 93700 / 132000 = 1.41x | 684 / 1260 = 1.84x | 5 / 11.5 = 2.30x | 14 / 12.5 = 0.89x |
| geometric mean | 0.67x [0.60, 0.77] n=18 | 1.32x [1.16, 1.51] n=18 | 1.31x [1.08, 1.62] n=18 | 1.37x [1.08, 1.75] n=18 | 0.97x [0.82, 1.18] n=18 |

MET

How this table was made: all 18 bossy cases ran twice, each time in one `--arm bossy --jobs 4` run (3 runs per case, so the time column is less exact), against the 2026-12-06 bare Opus 5.5 high baseline (13 cases from the `--jobs 1` run and 5 cases from the `--jobs 3` or `4` runs of the same day). Both large tasks save cost (`large-find-callers` 58% saved, `large-rename-option` 48% saved); the two losses are `fix-pagination-bug` (48% more) and `fix-sort-diagnosis` (9% more), where bossy routes unknown-cause failures to an Opus worker.

## Run A (#131): `--skill-effort`, 2026-12-07

Command: `npm run bench -- --arm bossy --skill-effort --runs 3 --max-cost-usd 7`, all 18 cases, 3 runs per case, `--jobs 1`, Claude Code 2.1.337. Raw usage: `evals-cost/results/20261207T113636Z-claude-opus-5-5-skill/usage.json` (gitignored, like every run's usage.json).

| bossy run | Passes | Cost | Cost per passing run | Median turns | Runs with a worker |
| --- | --- | --- | --- | --- | --- |
| 2026-12-06, bench effort high | 54 of 54 | $5.41 | $0.1002 | 11 | 6 of 54 |
| 2026-12-07, bench effort high | 52 of 54 | $5.46 | $0.1049 | 10.5 | 7 of 54 |
| Run A, `--skill-effort` | 54 of 54 | $5.52 | $0.1023 | 10.5 | 7 of 54 |

Run A against the two earlier runs pooled: cost 1.007x, 95% bootstrap interval [0.985, 1.031] (geometric mean of per-case median ratios, 10000 resamples), per case 0.9x to 1.15x. The noise floor in #131 is [0.981, 1.032] and 0.89x to 1.14x per case, so leaving `CLAUDE_CODE_EFFORT_LEVEL` unset changed no cost beyond noise; only fix-pagination-bug (1.15x) sits just past the per-case range. The workers ran as their routing table says: 6 Senior builders (opus/high, both unknown-cause bug cases, every run) and 1 Intern researcher (haiku/medium, find-and-answer); 47 of 54 runs had no worker.

Against the 2026-12-06 bare Opus 5.5 high baseline: bossy 31% less cost, 38% less per passing run, 54 of 54 against 48 of 54. Time is not comparable with the first bossy run, which ran 4 jobs at once.
