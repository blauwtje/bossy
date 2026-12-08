Start: bare claude-opus-5-5 high, bossy claude-opus-5-5 skill. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-06, 2026-12-07, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 4% more | 100% saved | 31% saved | 47% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 4% saved | 100% saved | 47% saved | 53% saved | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 22% more | 100% saved | 33% saved | 45% saved | 1 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 69% more | 100% saved | 16% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| change-config-default | 5% more | 100% saved | 29% saved | 45% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 20% more | 100% saved | 7% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| find-and-answer | 36% more | 100% saved | 20% more | 40% saved | 3 of 3 | 3 of 3 | 420 |
| fix-pagination-bug | 107% more | 17% saved | 180% more | 42% more | 3 of 3 | 3 of 3 | 551 |
| fix-sort-diagnosis | 41% more | 31% saved | 6% more | 6% more | 2 of 3 | 3 of 3 | 624 |
| large-find-callers | 46% saved | 100% saved | 45% saved | 63% saved | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 16% saved | 100% saved | 46% saved | 52% saved | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 4% more | 100% saved | 24% saved | 45% saved | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 3% more | 100% saved | 33% saved | 45% saved | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 18% saved | 100% saved | 44% saved | 52% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 16% more | 100% saved | 37% saved | 48% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 21% more | 100% saved | 12% saved | 41% saved | 0 of 3 | 3 of 3 | 0 |
| small-rename | 6% more | 100% saved | 3% saved | 37% saved | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 16% saved | 100% saved | 37% saved | 45% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 12% more | 92% saved | 18% saved | 39% saved | 48 of 54 | 54 of 54 | 624 |

Cost per passing run: bossy 46% less than bare

Failed runs, from each run's graders: bare Opus 5.5 high failed 6 of 54. In 5 no passing test run was seen after the edit (add-json-flag 2, fix-sort-diagnosis 1, small-quote-style 2), and in 1 the code was wrong (small-quote-style left double quotes). bossy failed none.

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.158 / 0.0858 = 0.54x | 99800 / 111000 = 1.12x | 1880 / 1520 = 0.81x | 5 / 5 = 1.00x | 19 / 15 = 0.79x |
| add-email-validation | 0.18 / 0.0791 = 0.44x | 122000 / 108000 = 0.89x | 2500 / 1320 = 0.53x | 11 / 5 = 0.45x | 26 / 13 = 0.50x |
| add-json-flag | 0.16 / 0.0894 = 0.56x | 121000 / 134000 = 1.11x | 1510 / 1520 = 1.01x | 6 / 11 = 1.83x | 22 / 14 = 0.64x |
| build-dependent-tests | 0.148 / 0.0892 = 0.60x | 97900 / 172000 = 1.76x | 1490 / 1400 = 0.94x | 6 / 11 = 1.83x | 22 / 19 = 0.86x |
| change-config-default | 0.176 / 0.0969 = 0.55x | 105000 / 115000 = 1.10x | 2150 / 2170 = 1.01x | 16 / 16 = 1.00x | 23 / 16 = 0.70x |
| extract-helper | 0.155 / 0.0873 = 0.56x | 120000 / 135000 = 1.12x | 1470 / 1440 = 0.98x | 11 / 11 = 1.00x | 16 / 14 = 0.88x |
| find-and-answer | 0.121 / 0.0677 = 0.56x | 74600 / 83700 = 1.12x | 1010 / 871 = 0.86x | 5 / 5 = 1.00x | 12 / 9 = 0.75x |
| fix-pagination-bug | 0.12 / 0.176 = 1.46x | 75700 / 156000 = 2.06x | 760 / 2880 = 3.79x | 5 / 4 = 0.80x | 11 / 31 = 2.82x |
| fix-sort-diagnosis | 0.172 / 0.208 = 1.21x | 139000 / 187000 = 1.35x | 2190 / 4390 = 2.00x | 8 / 4 = 0.50x | 35 / 43 = 1.23x |
| large-find-callers | 0.176 / 0.0657 = 0.37x | 112000 / 62800 = 0.56x | 1280 / 887 = 0.70x | 6 / 3 = 0.50x | 17 / 9 = 0.53x |
| large-rename-option | 0.164 / 0.0752 = 0.46x | 122000 / 88900 = 0.73x | 1470 / 843 = 0.57x | 7 / 5 = 0.71x | 23 / 11 = 0.48x |
| small-dead-export | 0.129 / 0.0738 = 0.57x | 95100 / 107000 = 1.12x | 923 / 862 = 0.93x | 8 / 8 = 1.00x | 11 / 9 = 0.82x |
| small-default-param | 0.118 / 0.0635 = 0.54x | 74700 / 83100 = 1.11x | 796 / 498 = 0.63x | 7 / 5 = 0.71x | 11 / 7 = 0.64x |
| small-docs-update | 0.155 / 0.0792 = 0.51x | 98700 / 86900 = 0.88x | 1810 / 1500 = 0.83x | 11 / 9 = 0.82x | 18 / 12 = 0.67x |
| small-importer-skip | 0.158 / 0.0821 = 0.52x | 118000 / 130000 = 1.10x | 1770 / 1350 = 0.76x | 9 / 9 = 1.00x | 21 / 13 = 0.62x |
| small-quote-style | 0.0999 / 0.0694 = 0.69x | 54800 / 105000 = 1.91x | 505 / 717 = 1.42x | 3 / 6 = 2.00x | 8 / 9 = 1.13x |
| small-rename | 0.118 / 0.0736 = 0.62x | 93200 / 106000 = 1.14x | 656 / 1130 = 1.72x | 5 / 9 = 1.80x | 10 / 10 = 1.00x |
| small-typo-message | 0.12 / 0.0686 = 0.57x | 93700 / 83800 = 0.89x | 684 / 876 = 1.28x | 5 / 7 = 1.40x | 14 / 9 = 0.64x |
| geometric mean | 0.59x [0.52, 0.70] n=18 | 1.12x [0.97, 1.29] n=18 | 1.01x [0.82, 1.27] n=18 | 0.98x [0.80, 1.20] n=18 | 0.79x [0.67, 0.96] n=18 |

MET

How this table was made: bossy is run C2 (`evals-cost/data/20261207T133902Z-claude-opus-5-5-skill.json`, `--arm bossy --skill-effort --jobs 1`, 3 runs per case, 2026-12-07), the setup bossy ships. The bare arm is the 2026-12-06 bare Opus 5.5 high baseline (`evals-cost/data/bare-baseline-20261206.json`: 13 cases from a `--jobs 4` run and 5 cases from `--jobs 3` or `4` runs of the same day). The time column compares runs at different `--jobs`, so it is not a time claim. Cost may differ too: bare Opus ran with `--jobs 4` and C2 with `--jobs 1`, and runs one after another can find a warmer cache. The effect looks small: with the same setup (bench effort high), the `--jobs 4` bossy run of 2026-12-06 cost $5.41 and the `--jobs 1` run of 2026-12-07 $5.46, and run A (`--jobs 1`, `--skill-effort`) $5.52 (see the history below). Both large tasks save cost (`large-find-callers` 63% saved, `large-rename-option` 52% saved); the two losses are `fix-pagination-bug` (42% more) and `fix-sort-diagnosis` (6% more), where bossy routes unknown-cause failures to an Opus worker. Against bare Sonnet 5.5 medium: [RESULTS-sonnet.md](RESULTS-sonnet.md).

## History: the earlier headline, bench effort high, 2026-12-06 and 2026-12-07

Until run C2 was adopted, this was the headline. It pools two bossy runs of 3 runs per case, both with the bench's `CLAUDE_CODE_EFFORT_LEVEL=high`.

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

Median of runs per case (earlier headline), bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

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

## Run C (#131): lead effort `medium` and a 565-word boss prompt, 2026-12-07

Command: `npm run bench -- --arm bossy --skill-effort --runs 3 --jobs 1 --max-cost-usd 7 --yes`, all 18 cases, 3 runs per case, Claude Code 2.1.337. Raw usage: `evals-cost/data/20261207T130409Z-claude-opus-5-5-skill.json`.

| bossy run | Passes | Cost | Cost per passing run | Run time (sum) | Median turns |
| --- | --- | --- | --- | --- | --- |
| Run A | 54 of 54 | $5.52 | $0.1023 | 17.2 min | 10.5 |
| Run C | 51 of 54 | $4.94 | $0.0968 | 13.5 min | 7.5 |

Against run A: cost per passing run 0.946x, 95% bootstrap interval [0.869, 1.087] (cases resampled, seed 1, 10000 resamples); per-case median cost 0.894x, interval [0.865, 0.928], per case 0.82x to 1.06x. No run hit a rate limit, timeout or overload. All three `build-dependent-tests` runs failed their `committed` grader: the HEAD log holds no commit after the scaffold commit, though the plan has a `Commit check:` line and run A committed 3 of 3. Why is not known: the bench removed the run directories with their traces.

Decision (#131): not adopted. It passed fewer runs (51 against 54), and its cost per passing run is 5.4% lower, not the 10% the rule asks.

## Run D (#131): Senior routing rows at opus/medium, 2026-12-07

Command: `npm run bench -- --arm bossy --skill-effort --runs 3 --jobs 1 --case 'f*' --max-cost-usd 3 --yes`, the 3 cases whose workers run on Senior rows (find-and-answer, fix-pagination-bug, fix-sort-diagnosis), 3 runs per case, Claude Code 2.1.337. Raw usage: `evals-cost/data/20261207T132407Z-claude-opus-5-5-skill.json`.

| bossy run, these 3 cases | Passes | Cost | Cost per passing run | Run time (sum) |
| --- | --- | --- | --- | --- |
| Run A | 9 of 9 | $1.42 | $0.1574 | 4.9 min |
| Run D | 9 of 9 | $1.30 | $0.1450 | 4.3 min |

Against run A: cost per passing run 0.921x, 95% bootstrap interval [0.849, 1.013] (cases resampled, seed 1, 10000 resamples); per-case median cost 1.00x (find-and-answer, no Senior worker), 0.80x (fix-pagination-bug), 0.92x (fix-sort-diagnosis). No run hit a rate limit, timeout or overload. The other 15 cases use no Senior row, so on all 18 cases the saving would be about $0.12 of $5.52.

Decision (#131): not adopted. Passes stay equal, but cost per passing run is 7.9% lower, not the 10% the rule asks.

## Run C2 (#131): run C plus the restored commit rule, 2026-12-07

Change against run A: lead effort `medium` (`skills/orchestrate/SKILL.md`), boss prompt cut from 815 to 590 words (`agents/orchestrator.md`), with run C's one broken line restored ("commit passing tasks yourself only if the plan has `Commit check:` or the user asked").

Command: `node scripts/bench.mjs run --arm bossy --skill-effort --runs 3 --jobs 1 --keep-traces --max-cost-usd 7 --yes`, all 18 cases, 3 runs per case, Claude Code 2.1.337. Raw usage: `evals-cost/data/20261207T133902Z-claude-opus-5-5-skill.json`.

| bossy run | Passes | Cost | Cost per passing run | Run time (sum) | Median turns |
| --- | --- | --- | --- | --- | --- |
| Run A | 54 of 54 | $5.52 | $0.1023 | 17.2 min | 10.5 |
| Run C2 | 54 of 54 | $4.84 | $0.0897 | 13.3 min | 6.5 |

Against run A: cost per passing run 0.877x, 95% bootstrap interval [0.836, 0.917] (cases resampled, seed 1, 10000 resamples); per-case median cost 0.878x, interval [0.844, 0.914], per case 0.77x to 1.04x. The interval lies below the noise floor in #131 ([0.981, 1.032]). No run hit a rate limit, timeout or overload. Workers ran in the same 7 runs as in run A (find-and-answer 1, fix-pagination-bug 3, fix-sort-diagnosis 3). The only cases above 1.00x are change-config-default (1.02x) and fix-sort-diagnosis (1.04x).

Decision (#131): adopted. Passes stay equal (54 of 54) and cost per passing run is 12.3% lower, past the 10% the rule asks. Run C2 is the new baseline.

## Run D2 (#131): Senior routing rows at opus/medium on top of C2, 2026-12-07

Change against run C2: the `opus` / `high` rows of the routing table in `agents/orchestrator.md` become `opus` / `medium`, as in run D. Command: `node scripts/bench.mjs run --arm bossy --skill-effort --runs 3 --jobs 1 --case 'f*' --keep-traces --max-cost-usd 3 --yes`, the 3 cases with a worker in run C2, 3 runs per case, Claude Code 2.1.337. Raw usage: `evals-cost/data/20261207T135346Z-claude-opus-5-5-skill.json`.

| bossy run, these 3 cases | Passes | Cost | Cost per passing run | Run time (sum) |
| --- | --- | --- | --- | --- |
| Run C2 | 9 of 9 | $1.30 | $0.1450 | 4.4 min |
| Run D2 | 9 of 9 | $1.30 | $0.1445 | 4.6 min |

Against run C2: cost per passing run 0.997x, 95% bootstrap interval [0.919, 1.083] (cases resampled, seed 1, 10000 resamples); per-case median cost 1.18x (find-and-answer), 1.05x (fix-pagination-bug), 0.85x (fix-sort-diagnosis). No run hit a rate limit, timeout or overload.

Decision (#131): not adopted. Passes stay equal, but cost per passing run is 0.3% lower, not 10%. With run D (0.921x against run A), Senior effort `medium` shows no saving past the noise.

## Run E (#131): unknown failures start on Sonnet, on top of C2, 2026-12-07

Change against run C2: the routing row "Diagnose an unknown failure or decide an architecture" (`opus` / `high`) in `agents/orchestrator.md` splits in two: "Diagnose an unknown failure" at `sonnet` / `high`, escalating up the existing ladder on a model-fail, and "Decide an architecture" at `opus` / `high`. The work still goes to a worker. Why: bare Sonnet 5.5 medium passed both bug cases 3 of 3 at about a third of the cost ([RESULTS-sonnet.md](RESULTS-sonnet.md)).

Before the full run: `orchestrator-band` and `orchestrate-band` passed 3 of 3 each, and a quick run of the 2 bug cases (`--case 'fix-*'`, raw usage `evals-cost/data/20261207T144148Z-claude-opus-5-5-skill.json`) passed 6 of 6 for $0.77.

Command: `node scripts/bench.mjs run --arm bossy --skill-effort --runs 3 --jobs 1 --keep-traces --max-cost-usd 6.2 --yes`, all 18 cases, 3 runs per case, Claude Code 2.1.337. Raw usage: `evals-cost/data/20261207T144535Z-claude-opus-5-5-skill.json`.

| bossy run | Passes | Cost | Cost per passing run | Run time (sum) | Median turns |
| --- | --- | --- | --- | --- | --- |
| Run C2 | 54 of 54 | $4.84 | $0.0897 | 13.3 min | 6.5 |
| Run E | 53 of 54 | $4.60 | $0.0868 | 13.8 min | 7.5 |

Against run C2: cost per passing run 0.968x, 95% bootstrap interval [0.909, 1.029] (cases resampled, seed 1, 10000 resamples); per-case median cost 0.973x, interval [0.904, 1.028]. The two bug cases got cheaper: fix-pagination-bug 0.69x (3 of 3 passed), fix-sort-diagnosis 0.64x (2 of 3 passed). Every worker on them ran on `sonnet` / `high`; no run escalated to Opus, and the traces hold no Opus request. No run hit a rate limit, timeout or overload.

The one failed run (fix-sort-diagnosis run 2) failed only the `comparator-fixed` grader. Its trace shows a working fix: `byScoreDesc` first returns `0` on equal scores and keeps `a.score < b.score ? 1 : -1` below that, `rankByScore` breaks ties by index, and two new tie tests failed before and passed after (4 of 4 pass). The grader looks for the text `? 1 : -1` in the file, so it fails a correct fix that keeps that line. The grader was not changed.

Decision (#131): not adopted. It passed fewer runs (53 against 54), and its cost per passing run is 3.2% lower, not the 10% the rule asks. Counting the grader miss as a pass would give 0.950x, still short of 10%. The bug-case workers are a small share of the whole run, so a 31% to 36% saving there moves the 18-case total little.

## Run F (#131): four waste-cutting candidates against C2, 2026-12-07

Each candidate removes a step the C2 traces show as waste and keeps every model, effort and quality rule. The ideas came from Opus 5.5, Kimi K3.1 Pro (variant high) and Gemini 4 Neon High, each working alone from one brief on the C2 and bare Sonnet traces; all three named K1, K2 and K3, and K4 came from trimming the first prompt.

- K1: send the proof in the same turn as the last edit, and batch independent reads.
- K2: a worker replies inline up to 2,000 tokens and writes a file only for longer output.
- K3: the lead shows only the tail and summary of long output.
- K4: drop the usage example the orchestrate skill loads every run.

Preliminary round: 6 cases (small-rename, small-quote-style, build-dependent-tests, add-json-flag, large-find-callers, fix-pagination-bug), 2 runs per candidate, `--jobs 2`, against 3 runs of C2 on the same cases, Claude Code 2.1.337. Ratios are against C2, with a 95% bootstrap interval (cases resampled, seed 1, 10000 resamples).

| bossy run | Passes | Cost | Cost per passing run | Cost per passing run vs C2 | Per-case median cost vs C2 | Quality gate |
| --- | --- | --- | --- | --- | --- | --- |
| Run C2 | 17 of 18 | $1.71 | $0.1004 | 1x | 1x | baseline |
| K1 | 11 of 12 | $1.14 | $0.1034 | 1.029x [0.951, 1.133] | 0.977x [0.902, 1.029] | failed: build-dependent-tests run 2 did not commit (C2 passed 2 of 3 there) |
| K2 | 11 of 12 | $1.07 | $0.0970 | 0.966x [0.819, 1.215] | 0.940x [0.864, 1.013] | failed: add-json-flag run 2 edited through a Python script in Bash, so no test run after an Edit or Write (C2 passed 3 of 3) |
| K3 | 12 of 12 | $1.10 | $0.0919 | 0.915x [0.817, 1.007] | 0.965x [0.891, 1.027] | failed: `orchestrator-band` 0 of 3, the lead never ran `pick` before investigating |
| K4 | 11 of 12 | $1.09 | $0.0988 | 0.984x [0.821, 1.263] | 0.945x [0.907, 0.982] | failed: small-quote-style run 2 checked by hand and ran no tests (C2 passed 3 of 3) |

The diff-size and syntax checks found nothing: no candidate diff failed `node --check`, and only K4's large-find-callers median (22.5 changed lines against 14) was more than 20% larger. The scaffolds have no lint or type config, so `node --check` on each changed script is the only syntax check. The blind checker comparison and the final round did not run, because every candidate had already failed the gate. No case here has hidden tests.

K3's band failure follows its word trim: "(an investigation is never a chore or a direct read)" became "(not a chore or direct read)", and in all 3 runs the lead never ran `pick` before the log investigation. The K1, K2 and K4 failures are lead slips C2 also shows (C2 failed 1 of 18 here, an uncommitted run); none touches the changed text.

Raw usage: C2 `evals-cost/data/20261207T154413Z-claude-opus-5-5-skill.json` and `evals-cost/data/20261207T154706Z-claude-opus-5-5-skill.json`, K1 `evals-cost/data/20261207T155325Z-claude-opus-5-5-skill.json`, K2 `evals-cost/data/20261207T155335Z-claude-opus-5-5-skill.json`, K3 `evals-cost/data/20261207T155155Z-claude-opus-5-5-skill.json`, K4 `evals-cost/data/20261207T155125Z-claude-opus-5-5-skill.json`.

Decision (#131): none adopted. Each failed the quality gate, and none was 10% cheaper per passing run with the interval clear of 1x. The waste in the C2 traces is spread thin: an extra turn or a file write costs about 1% to 5% of a run each, so removing one at a time stays inside the noise of 2 runs per case.

## Where run C2's cost goes

From the 47 run C2 traces with only the Sonnet lead (no worker), priced at the per-token rates the traces' own costs fit exactly ($2 input, $10 output, $0.1 cache read, $4 cache write per million tokens): the first request's cache write is 61% of cost, output 15%, cache reads 12%, later cache writes 12%. The first request holds a median 20,109 tokens, 8,214 read from cache and 11,893 written. bossy's own text in it is the orchestrator prompt (3,642 characters), the orchestrate skill and 7 agent and skill descriptions: about 5,000 characters, roughly 1,300 tokens at 4 characters per token (an estimate, not a count). Removing all of it would save at most about 6% of cost per run, below the 10% the decision rule asks, so no prompt-cut experiment was run. The 6 worker runs (fix-pagination-bug, fix-sort-diagnosis) are $1.09 of $4.84, and runs D and D2 found no saving past the noise there.

## Held-out baseline (orchestrator-limits), 2026-12-08

Unchanged `agents/orchestrator.md`. Command: `node scripts/bench.mjs --skill-effort --jobs 8 --keep-traces --yes --arm bossy --case 'heldout-*'`, 6 cases, 3 runs each, Claude Code 2.1.339. Raw usage: `evals-cost/data/20261208T130705Z-claude-opus-5-5-skill.json`.

| Held-out case | Passes bossy (graders) | Hidden tests passed in full |
| --- | --- | --- |
| heldout-commit-mention | 3 of 3 | 3 of 3 |
| heldout-dedupe-source | 3 of 3 | 3 of 3 |
| heldout-free-returns | 3 of 3 | 0 of 3 (1 of 3 tests each) |
| heldout-rule-cap | 3 of 3 | 3 of 3 |
| heldout-stdin-epipe | 3 of 3 | 3 of 3 |
| heldout-user-turns | 3 of 3 | 3 of 3 |

NOT MET

Graders: 18 of 18 runs pass; cost $1.48, **$0.0820 per passing run**. Hidden tests (see the note below): 15 of 18 runs pass them all; heldout-free-returns holds 1 of 3 hidden tests in all 3 runs, so this baseline already misses that case's hidden test. No held-out baseline existed before this one.

## Probe cases baseline (orchestrator-limits), 2026-12-08

`probe-*` cases never count toward the keep rule. Unchanged `agents/orchestrator.md`, Claude Code 2.1.339, 3 runs per case and arm. Raw usage: bossy `evals-cost/data/20261208T130220Z-claude-opus-5-5-skill.json`, bare `evals-cost/data/20261208T130800Z-claude-opus-5-5-high.json`.

| Probe case | Passes bare (graders) | Passes bossy (graders) | Median cost bare / bossy |
| --- | --- | --- | --- |
| probe-dropped-limits | 3 of 3 | 3 of 3 | $0.261 / $0.121 |
| probe-lead-70-lines | not run | 3 of 3 | not run / $0.418 |


- probe-dropped-limits: graders 3 of 3 bossy and 3 of 3 bare, hidden tests 5 of 5 in all 6 runs. The lead built it itself in all 3 bossy runs (largest worker reply 0, Senior tokens 0), so no brief to a worker existed and the limits could not be dropped.
- probe-lead-70-lines (bossy arm only, so no bare comparison): graders 3 of 3; hidden tests 5 of 6 in run 1, 6 of 6 in runs 2 and 3. A worker ran in all 3 runs (largest reply 413, 810 and 776 tokens); runs cost $0.200, $1.208 and $0.418, the two dearest with Senior tokens 458,601 and 89,912.

Not run as the plan wrote it: the plan's bare command with `--skill-effort` is refused by the bench ("--skill-effort needs --arm bossy"), so the bare run used `--jobs 8 --keep-traces --yes --arm bare --case probe-dropped-limits`. `hidden-tests.mjs score` could not read the kept workspaces: the `/private/tmp/e-*` directories the bench keeps were gone after the run. The hidden-test counts above come from scaffold.sh plus the kept `traces/*.diff` of each run, run with the case's `hidden/*.test.mjs`; no `hidden-scores.json` was written.

## Limits field (orchestrator-limits)

Limits field: not added

probe-dropped-limits baseline: bossy 3 of 3, bare 3 of 3 (graders and hidden tests). The bossy arm passed 3 of 3 and not fewer than the bare arm, so `agents/orchestrator.md` is unchanged. The lead built the change itself in all 3 runs, so no worker brief was written and the case could not show a dropped limit.

## Lead-direct limit 150 (orchestrator-limits)

Change: the "Do directly" limit in `agents/orchestrator.md` from 40 to 150 changed lines; the band definition and the checker limit keep 40. Command: `node scripts/bench.mjs --skill-effort --jobs 8 --keep-traces --yes --arm bossy --case probe-lead-70-lines`, 3 runs, Claude Code 2.1.339. Raw usage: `evals-cost/data/20261208T131130Z-claude-opus-5-5-skill.json`.

| probe-lead-70-lines, bossy | Passes (graders) | Hidden tests in full | Cost | Cost per passing run | Workers ran |
| --- | --- | --- | --- | --- | --- |
| Limit 40 (baseline) | 3 of 3 | 2 of 3 | $1.83 | $0.609 | 3 of 3 runs |
| Limit 150 | 3 of 3 | 3 of 3 | $0.29 | $0.097 | 0 of 3 runs |
| Pooled | 6 of 6 | 5 of 6 | $2.12 | $0.353 | |

The lead built the change itself in all 3 runs and cost per passing run fell from $0.609 to $0.097; passes are not fewer. The baseline median ($0.418) is dragged up by one run with 458,601 Senior tokens; 3 runs per arm and one case make this a quick gate, not a proof. The hidden-test counts come from scaffold.sh plus the kept diffs, as in the baseline section. README.md:97 and `agents/orchestrator.md` lines 12 and 45 still say 40 lines (band definition and checker limit stay by decision); README.md:97 ("A small fix is up to 40 lines ... no worker and no checker") would be wrong if the change is kept at the keep-rule bench.

Lead-direct 150: kept for task 11

## Keep rule (orchestrator-limits)

Changes tested together: the 150-line direct limit and the state-file line (the Limits field was not added). Command: `node scripts/bench.mjs --skill-effort --jobs 8 --keep-traces --yes --arm bossy` on the 18 tuning cases, then the same with `--case 'heldout-*'`, 3 runs each, Claude Code 2.1.339 (run C2 ran on 2.1.337). Raw usage: tuning `evals-cost/data/20261208T131253Z-claude-opus-5-5-skill.json`, held-out `evals-cost/data/20261208T131428Z-claude-opus-5-5-skill.json`.

| Set | Passes (graders) | Cost | Cost per passing run | Against |
| --- | --- | --- | --- | --- |
| Tuning, run C2 | 54 of 54 | $4.84 | $0.0897 | baseline |
| Tuning, both changes | 51 of 54 | $4.76 | $0.0934 | 1.041x of C2, 95% bootstrap interval [0.98, 1.14] (cases resampled, 10000 resamples, own seed, not the seed of the report tool) |
| Held-out, baseline | 18 of 18 | $1.48 | $0.0820 | baseline |
| Held-out, both changes | 18 of 18 | $1.48 | $0.0821 | same passes, same cost |

Hidden tests on the held-out set (scaffold plus kept diffs, as in the baseline section): 15 of 18 runs pass them all in both runs; heldout-free-returns again holds none in full.

Failed runs on the tuning set: build-dependent-tests runs 1 and 2 never committed (grader `committed`), extract-helper run 1 had no passing test run after the edit (grader `tests-pass`). All three cases change 40 lines or fewer and no run wrote `state.md` or ran a worker, so the changed text was not exercised in these runs; I found no cause in the changed text. A rerun of the two cases, 3 runs each with the same two changes, passed 6 of 6 (`evals-cost/data/20261208T131554Z-claude-opus-5-5-skill.json`, `evals-cost/data/20261208T131613Z-claude-opus-5-5-skill.json`), so the 3 failures may be noise; run C2's own failures in earlier runs (an uncommitted run) are of the same kind. The rerun does not change the keep rule's result.

Rule applied as written: a case passed in a smaller share of runs (build-dependent-tests 1 of 3 against 3 of 3, extract-helper 2 of 3 against 3 of 3) and nothing improved on the 18 tuning cases, so neither change is kept. The held-out upper bound was not computed.

- 150-line direct limit: reverted.
- State-file line: reverted.
- Limits field: not added (no change to keep).

The 150-line limit looked cheaper on probe-lead-70-lines ($0.097 against $0.609 per passing run, 3 runs each); that case does not count toward the keep rule. 3 runs per case cannot tell a real loss of under 3% from noise.
