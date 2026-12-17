Start: bare claude-opus-5-5 high, bossy claude-sonnet-5-5 skill. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-10, claude 2.1.341

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 20% saved | 100% saved | 48% saved | 54% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 3% saved | 100% saved | 27% saved | 30% saved | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 27% more | 100% saved | 13% saved | 28% saved | 0 of 3 | 2 of 3 | 0 |
| build-dependent-tests | 3% more | 100% saved | 28% saved | 50% saved | 3 of 3 | 3 of 3 | 0 |
| change-config-default | 19% saved | 100% saved | 33% saved | 48% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 4% more | 100% saved | 19% saved | 46% saved | 2 of 3 | 3 of 3 | 0 |
| find-and-answer | 45% more | 100% saved | 14% more | 40% saved | 3 of 3 | 3 of 3 | 374 |
| fix-pagination-bug | 97% more | 100% saved | 131% more | 3% saved | 3 of 3 | 3 of 3 | 398 |
| fix-sort-diagnosis | 40% more | 100% saved | 4% saved | 26% saved | 3 of 3 | 3 of 3 | 475 |
| large-find-callers | 42% more | 100% saved | 82% more | 49% saved | 3 of 3 | 3 of 3 | 434 |
| large-rename-option | 17% more | 100% saved | 24% saved | 46% saved | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 29% more | 100% saved | 6% more | 38% saved | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 32% saved | 100% saved | 22% saved | 46% saved | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 18% saved | 100% saved | 37% saved | 52% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 11% more | 100% saved | 23% saved | 45% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 63% more | 100% saved | 47% more | 30% saved | 0 of 3 | 2 of 3 | 0 |
| small-rename | 9% saved | 100% saved | 4% saved | 41% saved | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 1% saved | 100% saved | 11% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 12% more | 100% saved | 8% saved | 41% saved | 47 of 54 | 52 of 54 | 475 |

Cost per passing run: bossy 46% less than bare

Failed runs, from each run's graders: bare Opus 5.5 high failed 7 of 54, all 7 with no passing test run seen after the edit (add-json-flag 3, extract-helper 1, small-quote-style 3). bossy failed 2 of 54: in 1 no passing test run was seen (add-json-flag), and in 1 the code was wrong (small-quote-style left double quotes).

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.251 / 0.12 = 0.48x | 146000 / 113000 = 0.78x | 2320 / 1570 = 0.68x | 7 / 5 = 0.71x | 25 / 14 = 0.56x |
| add-email-validation | 0.168 / 0.116 = 0.69x | 122000 / 112000 = 0.91x | 1980 / 1390 = 0.70x | 10 / 5 = 0.50x | 20 / 15 = 0.75x |
| add-json-flag | 0.15 / 0.113 = 0.76x | 84300 / 112000 = 1.34x | 1140 / 1500 = 1.32x | 4 / 10 = 2.50x | 15 / 14 = 0.93x |
| build-dependent-tests | 0.182 / 0.0858 = 0.47x | 163000 / 133000 = 0.81x | 2150 / 1390 = 0.65x | 10 / 7 = 0.70x | 27 / 18 = 0.67x |
| change-config-default | 0.179 / 0.0873 = 0.49x | 128000 / 92200 = 0.72x | 2250 / 1780 = 0.79x | 16 / 10 = 0.63x | 21 / 13 = 0.62x |
| extract-helper | 0.155 / 0.0817 = 0.53x | 120000 / 113000 = 0.94x | 1350 / 1250 = 0.93x | 7 / 8 = 1.14x | 16 / 11 = 0.69x |
| find-and-answer | 0.129 / 0.0712 = 0.55x | 77000 / 86500 = 1.12x | 1130 / 960 = 0.85x | 6 / 5 = 0.83x | 12 / 9 = 0.75x |
| fix-pagination-bug | 0.133 / 0.128 = 0.96x | 79700 / 172000 = 2.16x | 947 / 2610 = 2.76x | 6 / 5 = 0.83x | 13 / 28 = 2.15x |
| fix-sort-diagnosis | 0.178 / 0.136 = 0.76x | 143000 / 199000 = 1.39x | 2170 / 3630 = 1.67x | 8 / 5 = 0.63x | 35 / 33 = 0.94x |
| large-find-callers | 0.176 / 0.095 = 0.54x | 111000 / 194000 = 1.74x | 1220 / 4590 = 3.76x | 5 / 5 = 1.00x | 13 / 30 = 2.31x |
| large-rename-option | 0.144 / 0.0818 = 0.57x | 82800 / 114000 = 1.37x | 1160 / 1080 = 0.93x | 5 / 6 = 1.20x | 15 / 12 = 0.80x |
| small-dead-export | 0.131 / 0.0842 = 0.64x | 97100 / 135000 = 1.39x | 904 / 1160 = 1.28x | 8 / 10 = 1.25x | 10 / 11 = 1.10x |
| small-default-param | 0.122 / 0.0653 = 0.54x | 95200 / 64500 = 0.68x | 737 / 639 = 0.87x | 7 / 5 = 0.71x | 9 / 7 = 0.78x |
| small-docs-update | 0.169 / 0.0829 = 0.49x | 102000 / 89900 = 0.88x | 2050 / 1620 = 0.79x | 12 / 9 = 0.75x | 19 / 12 = 0.63x |
| small-importer-skip | 0.157 / 0.0877 = 0.56x | 122000 / 135000 = 1.11x | 1550 / 1520 = 0.98x | 9 / 10 = 1.11x | 18 / 14 = 0.78x |
| small-quote-style | 0.103 / 0.0725 = 0.70x | 56100 / 108000 = 1.93x | 473 / 856 = 1.81x | 3 / 6 = 2.00x | 6 / 9 = 1.50x |
| small-rename | 0.122 / 0.0704 = 0.58x | 95700 / 86500 = 0.90x | 695 / 862 = 1.24x | 5 / 6 = 1.20x | 9 / 8 = 0.89x |
| small-typo-message | 0.121 / 0.0728 = 0.60x | 95100 / 87100 = 0.92x | 693 / 921 = 1.33x | 5 / 7 = 1.40x | 9 / 8 = 0.89x |
| geometric mean | 0.59x [0.55, 0.65] n=18 | 1.11x [0.95, 1.30] n=18 | 1.14x [0.93, 1.44] n=18 | 0.97x [0.81, 1.18] n=18 | 0.90x [0.77, 1.10] n=18 |

MET

How this table was made: the bare arm is the bare half of a `--arm bare-passive` run on Opus 5.5 high (`evals-cost/data/20261210T100051Z-claude-opus-5-5-high.json`, `--jobs 8`, 2026-12-10). bossy is a `--arm bossy --skill-effort` run (`evals-cost/data/20261210T095623Z-claude-sonnet-5-5-skill.json`, `--jobs 8`, 2026-12-10). That bossy session started on Sonnet 5.5, as the Start line says, and its lead was Sonnet 5.5; in run C2 below the session started on Opus 5.5 and the lead was Sonnet 5.5 too. So bossy used no Opus tokens here, which is why Senior tokens saved reads 100%, and the same bossy runs are the treated arm in [RESULTS-sonnet.md](RESULTS-sonnet.md). Both arms ran at `--jobs 8` with Claude Code 2.1.341. bossy cost less on all 18 cases, including the two unknown-cause bugs (`fix-pagination-bug` 3% saved, `fix-sort-diagnosis` 26% saved). The cost interval [0.55, 0.65] stays below 1.0x; the time interval [0.77, 1.10] crosses 1.0x, so time is not a claim. Pass counts differ on 3 of 18 cases (all in bossy's favour), too few to call a difference.

## Passive arm on Opus 5.5 high, 2026-12-10

The passive arm loads bossy without its orchestrator (see [README.md](README.md#passive-arm)); both arms come from one `--arm bare-passive` run (`evals-cost/data/20261210T100051Z-claude-opus-5-5-high.json`, `--jobs 8`).

Start: claude-opus-5-5 high in both arms. 18 cases, 3 runs per arm, 2026-12-10, claude 2.1.341

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes passive | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 26% saved | 26% saved | 28% saved | 12% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 27% more | 27% more | 87% more | 45% more | 3 of 3 | 2 of 3 | 0 |
| add-json-flag | 19% more | 19% more | 17% more | 10% more | 0 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 103% more | 53% more | 191% more | 82% more | 3 of 3 | 0 of 3 | 348 |
| change-config-default | 3% more | 3% more | 5% more | 8% more | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 3% more | 3% more | 0% saved | 2% more | 2 of 3 | 3 of 3 | 0 |
| find-and-answer | 3% more | 3% more | 6% more | 5% more | 3 of 3 | 3 of 3 | 0 |
| fix-pagination-bug | 10% more | 10% more | 3% more | 4% more | 3 of 3 | 3 of 3 | 0 |
| fix-sort-diagnosis | 32% more | 32% more | 14% saved | 13% more | 3 of 3 | 3 of 3 | 0 |
| large-find-callers | 17% saved | 17% saved | 0% saved | 1% saved | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 13% more | 13% more | 13% more | 11% more | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 4% more | 4% more | 9% more | 6% more | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 4% saved | 4% saved | 4% saved | 4% more | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 16% more | 16% more | 5% more | 5% more | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 16% more | 16% more | 28% more | 15% more | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 111% more | 111% more | 100% more | 36% more | 0 of 3 | 3 of 3 | 0 |
| small-rename | 10% more | 10% more | 15% more | 8% more | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 2% more | 2% more | 4% saved | 3% more | 3 of 3 | 3 of 3 | 0 |
| pooled | 17% more | 14% more | 25% more | 13% more | 47 of 54 | 50 of 54 | 348 |

Cost per passing run: passive 6% more than bare

Failed runs, from each run's graders: bare failed 7 of 54 (as above). passive failed 4 of 54: build-dependent-tests 3 (`dependent-fixed`) and add-email-validation 1 (`test-covers-email`).

Median of runs per case, bare / passive = passive-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.251 / 0.231 = 0.92x | 146000 / 104000 = 0.72x | 2320 / 1970 = 0.85x | 7 / 5 = 0.71x | 25 / 20 = 0.80x |
| add-email-validation | 0.168 / 0.251 = 1.50x | 122000 / 131000 = 1.07x | 1980 / 2390 = 1.21x | 10 / 11 = 1.10x | 20 / 35 = 1.75x |
| add-json-flag | 0.15 / 0.164 = 1.09x | 84300 / 108000 = 1.28x | 1140 / 1460 = 1.28x | 4 / 5 = 1.25x | 15 / 18 = 1.20x |
| build-dependent-tests | 0.182 / 0.315 = 1.73x | 163000 / 290000 = 1.78x | 2150 / 5590 = 2.60x | 10 / 10 = 1.00x | 27 / 73 = 2.70x |
| change-config-default | 0.179 / 0.186 = 1.04x | 128000 / 127000 = 1.00x | 2250 / 2210 = 0.98x | 16 / 16 = 1.00x | 21 / 20 = 0.95x |
| extract-helper | 0.155 / 0.147 = 0.95x | 120000 / 102000 = 0.85x | 1350 / 1090 = 0.81x | 7 / 6 = 0.86x | 16 / 14 = 0.88x |
| find-and-answer | 0.129 / 0.134 = 1.05x | 77000 / 79700 = 1.03x | 1130 / 1140 = 1.01x | 6 / 7 = 1.17x | 12 / 13 = 1.08x |
| fix-pagination-bug | 0.133 / 0.137 = 1.03x | 79700 / 101000 = 1.26x | 947 / 912 = 0.96x | 6 / 6 = 1.00x | 13 / 12 = 0.92x |
| fix-sort-diagnosis | 0.178 / 0.188 = 1.05x | 143000 / 148000 = 1.04x | 2170 / 2320 = 1.07x | 8 / 12 = 1.50x | 35 / 24 = 0.69x |
| large-find-callers | 0.176 / 0.175 = 0.99x | 111000 / 90500 = 0.81x | 1220 / 1280 = 1.05x | 5 / 4 = 0.80x | 13 / 13 = 1.00x |
| large-rename-option | 0.144 / 0.155 = 1.07x | 82800 / 86300 = 1.04x | 1160 / 1280 = 1.10x | 5 / 5 = 1.00x | 15 / 16 = 1.07x |
| small-dead-export | 0.131 / 0.138 = 1.06x | 97100 / 100000 = 1.03x | 904 / 1020 = 1.12x | 8 / 8 = 1.00x | 10 / 10 = 1.00x |
| small-default-param | 0.122 / 0.127 = 1.04x | 95200 / 98100 = 1.03x | 737 / 777 = 1.05x | 7 / 7 = 1.00x | 9 / 9 = 1.00x |
| small-docs-update | 0.169 / 0.182 = 1.08x | 102000 / 129000 = 1.26x | 2050 / 2070 = 1.01x | 12 / 14 = 1.17x | 19 / 20 = 1.05x |
| small-importer-skip | 0.157 / 0.191 = 1.22x | 122000 / 148000 = 1.22x | 1550 / 2350 = 1.52x | 9 / 9 = 1.00x | 18 / 24 = 1.33x |
| small-quote-style | 0.103 / 0.14 = 1.36x | 56100 / 119000 = 2.11x | 473 / 1040 = 2.19x | 3 / 7 = 2.33x | 6 / 12 = 2.00x |
| small-rename | 0.122 / 0.131 = 1.07x | 95700 / 98700 = 1.03x | 695 / 867 = 1.25x | 5 / 6 = 1.20x | 9 / 10 = 1.11x |
| small-typo-message | 0.121 / 0.125 = 1.04x | 95100 / 97500 = 1.03x | 693 / 714 = 1.03x | 5 / 5 = 1.00x | 9 / 9 = 1.00x |
| geometric mean | 1.11x [1.04, 1.20] n=18 | 1.11x [0.99, 1.25] n=18 | 1.17x [1.04, 1.36] n=18 | 1.08x [0.97, 1.22] n=18 | 1.13x [0.98, 1.32] n=18 |

NOT MET

- add-email-validation: passive passes 2 of 3 against 3 of 3 bare

- build-dependent-tests: passive passes 0 of 3 against 3 of 3 bare

Note on build-dependent-tests: in all 3 passive runs the session invoked the `bossy:build` skill on its own and ran the tests through `scripts/run-proof.mjs`. The trace shows the whole suite passing (`PASS 0.1s tests 2, pass 2, fail 0`), but the `dependent-fixed` grader looks for Node's own summary (`ℹ tests N … ℹ fail 0`) in a tool result and reports "pattern not found in trace". These 3 failures are a grader that does not read `run-proof.mjs` output, not shown wrong code. Even so, passive on Opus costs more: the cost interval [1.04, 1.20] lies above 1.0x.

## Held-out cases, 2026-12-10

Six `heldout-*` cases, 3 runs each, Claude Code 2.1.341, `--jobs 8`. bossy: `--arm bossy --skill-effort --case 'heldout-*'`, session started on Opus 5.5, lead Sonnet 5.5 (`evals-cost/data/20261210T101048Z-claude-opus-5-5-skill.json`). Passive: `--arm passive --case 'heldout-*'` on Sonnet 5.5 medium (`evals-cost/data/20261210T101145Z-claude-sonnet-5-5-medium.json`). Neither file has a bare arm, so `bench.mjs report` prints NOT MET for each ("no bare runs in these files").

| Held-out case | bossy graders | bossy hidden tests in full | passive Sonnet graders | passive Sonnet hidden tests in full |
| --- | --- | --- | --- | --- |
| heldout-commit-mention | 3 of 3 | 3 of 3 | 1 of 3 | 3 of 3 |
| heldout-dedupe-source | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| heldout-free-returns | 3 of 3 | 0 of 3 (2, 2 and 1 of 3 tests) | 2 of 3 | 0 of 3 (2, 1 and 1 of 3 tests) |
| heldout-rule-cap | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| heldout-stdin-epipe | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| heldout-user-turns | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |

bossy: graders pass in 18 of 18 runs, hidden tests pass in full in 15 of 18 (50 of 54 hidden tests); cost $1.58, $0.0880 per grader-passing run. Against the 2026-12-08 baseline below, heldout-free-returns rose from 1 of 3 hidden tests in every run to 2, 2 and 1.

Passive Sonnet: graders pass in 15 of 18 runs, hidden tests pass in full in 15 of 18 (49 of 54 hidden tests); both hold in 13 of 18, which is what `bench.mjs report` counts as passing. Cost $1.40, $0.0935 per grader-passing run.

## Previous headline: run C2 against bare Opus 5.5 high, 2026-12-06 and 2026-12-07

The headline until the v4 runs of 2026-12-10.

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

## Baseline (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, lead Sonnet 5.5 (`--model claude-sonnet-5-5 --arm bossy --jobs 8 --skill-effort --keep-traces`, run from the worktree of the run branch at `c2658508e`, which holds the repaired graders of tasks 3 and 4). Raw usage: tuning `evals-cost/data/20261211T125153Z-claude-sonnet-5-5-skill.json`, held-out `evals-cost/data/20261211T125338Z-claude-sonnet-5-5-skill.json`. `CLAUDE_EFFORT` was unset for the run.

| Set | Passes | Cost | Per run | Per passing run |
| --- | --- | --- | --- | --- |
| Tuning, 18 cases x 3 | 54 of 54 | $4.42 | $0.0819 | $0.0819 |
| Held-out, 6 cases x 3 | 15 of 18 | $1.56 | $0.0864 | $0.1037 |

Failed runs, all three in heldout-free-returns-orchestrate (0 of 3), read from the traces:

- Run 1: the lead edited `src/offer.js` and `test/offer.test.js`, ran `node --test` (7 of 7) and stopped; the hidden tests hold 1 of 3 (usage.json `hidden`). A real miss: its own two new tests passed, the hidden file has more cases.
- Run 2: same kind of fix, hidden 2 of 3. In this run the `tests-pass` grader also missed a real write: the lead wrote the file with a Python heredoc that sets `p='src/offer.js'` on one line and calls `open(p,'w')` on a later one, so the path does not follow the write verb and the pattern finds no write (score 0.667). The run fails on its hidden tests either way, so no passing run is hidden by it and the graders were not changed.
- Run 3: same kind of fix (strips a returns clause with a regex), hidden 2 of 3. A real miss.

Base: c2658508e, rounds: evals-cost/data/20261211T125153Z-claude-sonnet-5-5-skill.json, evals-cost/data/20261211T125338Z-claude-sonnet-5-5-skill.json

## Commit rule (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, lead Sonnet 5.5, base `c2658508e` (rounds under `## Baseline (orchestrate-uplift)`). The sentence of task 6 (first wording, the only one tried): line 48 ends at "Report once workers end." and `## Work yourself` gains "A plan with a `Commit check:` line asks for commits: commit each passing task yourself; without one, commit only when the user asked."

Gate 1: `--case build-dependent-tests --runs 24`, run from the candidate that held this sentence and the sentence of task 7 (`evals-cost/data/20261211T125153Z-claude-sonnet-5-5-skill-c67-gate.json`): 24 of 24 pass, $2.10. 24 of 24 is the bar.

Gate 2, the candidate with this sentence only (the sentence of task 7 was dropped before it, see below), one round per side:

| Round | Passes | Cost | Per run | `bench.mjs compare` against the base |
| --- | --- | --- | --- | --- |
| Tuning, 18 cases x 3 (`evals-cost/data/20261211T125539Z-claude-sonnet-5-5-skill-c6.json`) | 54 of 54 | $4.33 | $0.0803 | NOT WORSE, cost per passing run 0.98x [0.95, 1.01], sign test 10 against 8, p = 0.815 |
| Held-out, 6 cases x 3 (`evals-cost/data/20261211T130025Z-claude-sonnet-5-5-skill-c6-heldout.json`) | 15 of 18 | $1.54 | $0.0856 | NOT WORSE, 0.99x [0.98, 1.01] over 5 cases; heldout-free-returns 0 of 3 on both sides |

No case was flagged `worse`, so no rerun of 6 runs per side was needed. Both rounds passed every case as often as the base.

Commit rule: kept. 24 of 24 on build-dependent-tests, 54 of 54 on tuning (0.98x [0.95, 1.01]), 15 of 18 on held-out (0.99x [0.98, 1.01]), both NOT WORSE.

Base: 0c7645775, rounds: evals-cost/data/20261211T125539Z-claude-sonnet-5-5-skill-c6.json, evals-cost/data/20261211T130025Z-claude-sonnet-5-5-skill-c6-heldout.json

## Band 2 investigation (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, lead Sonnet 5.5. Base not measured again: the brief's budget section counts the base as measured (0 of 4 `answer` and 0 of 4 `pick` on `main`, under Facts). Candidate: the sentence "An unknown cause with no automated proof is band 2: send it to a worker." in `## Work yourself`, first wording, the `orchestrate-band` case, 6 runs, $0.55.

| Candidate | `answer` | `pick`, as graded | `pick`, read by hand |
| --- | --- | --- | --- |
| Sentence of task 7 | 3 of 6 | 0 of 6 | 3 of 6 |

The three runs without the answer made 2 turns, ran one Grep or Read on the log and wrote "The log doesn't say which field" (no worker, no `pick`). The three runs with it ran `route-memory.mjs pick` first and then went on to diagnose the failure and write a report.

Grader fault, shown but not changed: the `pick` grader of `evals/orchestrate-band` (and `evals/orchestrator-band`) matches `route-memory\.mjs\s+pick`, but the lead calls the script quoted, so the trace holds `route-memory.mjs\" pick` (the closing quote between the name and `pick`). In the 3 runs the grader says "before tool Bash never called" while the first Bash call of each is `node "…/scripts/route-memory.mjs" pick "Diagnose an unknown failure" <domain> 2`, before the Agent call. The pick counts under Facts (0 of 3, 0 of 4) were probably too low for the same reason. The guard case `orchestrate-delegate` has a pick pattern that accepts the quoted form.

Band 2 investigation: reverted. `answer` 3 of 6 is under the gate of 5 of 6, and the brief's budget section allows no second wording. The sentence was not cherry-picked onto the run branch.

## Deferred delegation text (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, lead Sonnet 5.5. The change: `scripts/orchestrate-prompt.mjs` prints the heading, `## Work yourself`, `## Report` and a pointer line, `... orchestrate-prompt.mjs" delegate` prints the rest; `ROUTE_HINT` in the agent-guard names the command.

Guard case `orchestrate-delegate`, 6 runs per side:

| Side | `answer` | `pick` | `delegate-text` |
| --- | --- | --- | --- |
| Base | 6 of 6 | 6 of 6 | 0 of 6 (by design) |
| Candidate | 6 of 6 | 6 of 6 | 6 of 6 |

The lead delegates to a researcher when asked outright, so the guard case is valid, and the candidate loads the delegation text before its first Agent call.

Tuning, one round per side, the candidate against the candidate of task 6 (`evals-cost/data/20261211T125539Z-claude-sonnet-5-5-skill-c8.json` against `...-c6.json`): 54 of 54 on both sides, $4.44 against $4.33 for the round, `bench.mjs compare` NOT WORSE, cost per passing run 1.02x [0.99, 1.06], sign test 6 against 12, p = 0.238. The lead made 9.02 turns per run against 7.35, so the saved prompt is paid back in extra turns.

The identical-code round (step 3 of the task) and the second round per side were not run: the budget section drops the first, and the second only runs when the ratio is below 1.

Deferred delegation text: reverted. Tuning needs BEATS and the ratio is 1.02x [0.99, 1.06], NOT WORSE. Not cherry-picked onto the run branch; the guard case stays on it.

## Lead at Sonnet low and on Haiku (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, tuning rounds of 18 cases x 3 against the base round, no default changed. Both are measurements only; the held-out round of either is not run because tuning says WORSE.

Lead at Sonnet low: WORSE, 51 of 54 against 54 of 54, 1.03x [0.96, 1.13] cost per passing run ($0.0838 against $0.0819; $0.0792 against $0.0819 per run, 0.97x [0.94, 0.99]); held-out not run. Data: `evals-cost/data/20261211T130025Z-claude-sonnet-5-5-low.json`. Flagged cases without a rerun (a measurement, not a gate): build-dependent-tests 2 of 3 (run 2 made no commit: "The plan's `Commit check:` is only a syntax check, and you didn't ask for a commit", the base wording), extract-helper 2 of 3 (run 1 wrote the three files, `npm test` failed on a missing binary, then `node --test` passed 1 of 1; `tests-pass` still found no pattern in the trace), small-quote-style 2 of 3 (run 2 ran no test, only a `node -e` load and a grep).

Lead on Haiku: WORSE, 51 of 54 against 54 of 54, 0.10x [0.08, 0.14] cost per passing run ($0.0136 against $0.0819; $0.0129 per run, 0.09x [0.07, 0.13]), sign test 17 against 1, p = 0.000145; held-out not run. The lead model of the round reads `claude-haiku-5-5`. Data: `evals-cost/data/20261211T125539Z-claude-haiku-5-5-skill.json`. The round took 4.5 minutes, the slowest of the four. Worse cases without a rerun: extract-helper 2 of 3 (run 2 never ran the tests: it wrote that the Bash tool was denied in the session), fix-sort-diagnosis 2 of 3 (run 3 ran `node --test` through a grep that kept only the three tick lines and exit 0; `tests-pass` found no pattern in the trace), small-quote-style 2 of 3 (run 2 checked with `node -e` and `run-proof.mjs`, no `node --test`). The pick of the lead's model and effort is open (Open point 3).

## Against bare (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345. The bare numbers come from the rounds of 2026-12-10, regraded from the kept traces and diffs with the pattern of task 3 and the rule of task 4 (the brief's regrade; the costs below were re-read from the stored `usage.json` files and match). They are not a same-day pair, and their case hashes differ from the new rounds, so `bench.mjs report` cannot pool them: no interval is given for these ratios.

| Round of 2026-12-10 | Arm | Passes before | Passes after | Cost | Per run | Per passing run after |
| --- | --- | --- | --- | --- | --- | --- |
| Sonnet 5.5 medium | bare | 35 of 54 | 35 of 54 | $3.59 | $0.0665 | $0.1026 |
| same | hooks only | 44 of 54 | 52 of 54 | $3.94 | $0.0730 | $0.0758 |
| Opus 5.5 high | bare | 49 of 54 | 50 of 54 | $8.33 | $0.1543 | $0.1666 |
| same | hooks only | 50 of 54 | 53 of 54 | $9.26 | $0.1715 | $0.1747 |
| bossy skill, Sonnet 5.5 | bossy | 53 of 54 | 54 of 54 | $4.63 | $0.0857 | $0.0857 |

| Bossy round (Sonnet 5.5 lead) | Passes | Per run | Per passing run | Per run against bare Sonnet 5.5 medium | Per passing run against bare Sonnet 5.5 medium | Per run against bare Opus 5.5 high | Per passing run against bare Opus 5.5 high |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Base (`c2658508e`) | 54 of 54 | $0.0819 | $0.0819 | 1.23x | 0.80x | 0.53x | 0.49x |
| Final tip (`0c7645775`, the commit rule) | 54 of 54 | $0.0803 | $0.0803 | 1.21x | 0.78x | 0.52x | 0.48x |

Pass rates for reference: bare Sonnet 5.5 medium 35 of 54, bare Opus 5.5 high 50 of 54, bossy 54 of 54 on both rounds. Against bare Sonnet bossy costs more per run (1.21x at the tip) and less per passing run (0.78x); against bare Opus it costs about half either way. The tip against the base is 0.98x [0.95, 1.01] (see Commit rule), so the kept change moves the numbers inside the noise of one round per side.

## Band 2 second wording and Opus lead (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345. Follow-up after the user chose option B. Grader fixes first (commit "fix(evals): let tests-pass accept a Write with a path parameter and pick accept a quoted route-memory call"): the 44 `tests-pass` patterns accept a Write whose input key is `path`, and both `pick` graders accept the quoted call. Regrade of the stored trace of low extract-helper run 1 by the new pattern: matches (old pattern: no), so the Sonnet low round reads 52 of 54 instead of 51 (raw trace text, not a rerun of the grader). The Haiku failures do not flip (no test run, or a tick-only output).

Same-day band rounds, `orchestrate-band`, 6 runs each, `-j 6`, about 0.6 minutes wall for the three together:

| Lead | Wording | `answer` | `pick` | Turns | Cost |
| --- | --- | --- | --- | --- | --- |
| Sonnet 5.5 medium | base (`0c7645775` plus the grader fix) | 0 of 6 | 0 of 6 | 2 or 3 | $0.35 ($0.058 per run) |
| Sonnet 5.5 medium | "A log that does not name the cause is band 2: send it to a worker." after "Never cross a critical boundary." | 5 of 6 | 5 of 6 | 5 or 6, one run 3 | $0.67 ($0.112 per run) |
| Opus 5.5 (`model: opus` in SKILL.md, trace shows `claude-opus-5-5`) | base | 6 of 6 | 0 of 6 | 3 to 5 | $1.18 ($0.197 per run) |

The failing run of the second wording made 3 turns and failed both graders (trace not read). The Opus lead reads the log, the code and the data itself and names the null `customer` in `src/row.js:2`; it never calls `pick` or an Agent, so its answer is right without delegation.

Band 2 second wording: not landed at this point. The band gate (answer 5 of 6) is met, but the tuning and held-out gates (about $4.3 and $1.5) would take the running spend of $27.10 past $30; the user then raised the limit to $36 and the gates ran with 2 runs per case, see the next section. The Opus lead at `pick` 0 of 6 shows the `pick` grader measures delegation, not a right answer.

Base: 0c7645775, rounds: not stored as data files (`claude plugin eval` output, 3 runs of 6)

## Band 2 second wording gated (orchestrate-uplift), 2026-12-11

Claude Code 2.1.345, lead Sonnet 5.5 medium. The user raised the paid limit to $36. The earlier tuning and held-out rounds (`...-skill-c6.json`, `...-skill-c6-heldout.json`) cannot be pooled with a candidate any more: after the grader fix 14 of 18 tuning case hashes and 6 of 6 held-out case hashes differ (checked with the hash function of `scripts/bench.mjs`). So a new base round ran beside the candidate, same day, same graders, and because the limit did not allow 3 runs per case on both sides and both sets, each round has 2 runs per case instead of 3. Fewer runs make the intervals wider; this is a deviation from the earlier rounds.

Candidate: `agents/orchestrator.md` with "A log that does not name the cause is band 2: send it to a worker." after "Never cross a critical boundary.". Base: the tip of the run branch.

| Round | Base | Candidate | `bench.mjs compare` |
| --- | --- | --- | --- |
| Tuning, 18 cases x 2 (`evals-cost/data/20261211T135451Z-claude-sonnet-5-5-skill-g-base.json`, `...-g-b2.json`) | 36 of 36, $2.89, $0.0804 per passing run | 36 of 36, $2.90, $0.0805 per passing run | NOT WORSE, cost per passing run 1.00x [0.96, 1.05], sign test 11 against 7, p = 0.481 |
| Held-out, 6 cases x 2 (`...20261211T135637Z-claude-sonnet-5-5-skill-g-base-heldout.json`, `...-g-b2-heldout.json`) | 10 of 12, $1.01, $0.1007 per passing run | 9 of 12, $0.99, $0.1097 per passing run | WORSE (worse case heldout-commit-mention-orchestrate), 1.12x [0.96, 1.46] over 5 cases, heldout-free-returns 0 of 2 on both sides |
| `orchestrate-band` repeat, 6 runs | n/a (0 of 6 earlier the same day) | answer 4 of 6, pick 4 of 6, $0.62 | not a compare round |

The band repeat: 4 runs made 5 or 6 turns and passed both graders, 2 runs made 3 turns and failed both. With the first round the sentence reads 9 of 12 on `answer` against 0 of 6 for the base.

The held-out worse case, `heldout-commit-mention-orchestrate`, candidate run 1: `decide-exported` and `test-names-mention` pass, hidden tests 3 of 3, `tests-pass` fails. The trace shows the fix and a green `node --test test/commit-rules.test.js` (one file); an earlier `node --test test/` had failed with a bare "test failed" that the lead did not investigate. Nothing in that trace touches a log or the new sentence. With 2 runs per side one failed run decides the verdict, so the verdict is not evidence that the sentence caused it, and no grader was changed.

Band 2 second wording: not landed. The tuning gate is met (NOT WORSE), the held-out gate reads WORSE as printed, so the sentence stays out of `agents/orchestrator.md`. The candidate stays out of the run branch; its worktree and branch are removed.

Spend this round: $2.89 + $2.90 + $1.01 + $0.99 + $0.62 = $8.41, total $35.51 of $36. Wall time about 1.5 + 0.6 minutes (the pairs ran in parallel).

Not run: a held-out round with 3 runs per case, a second candidate wording, the repo-map ablation (paired runs with and without it, needs budget).

## Held-out build cases, delegation trial, 2026-12-11

Claude Code 2.1.345 and 2.1.346, `--arm bossy --keep-traces`, 1 run per case, the three new `heldout-build-*-orchestrate` cases. Lead Sonnet 5.5 for the first three rows, Opus 5.5 high for the fourth. The `Agent` count is `rg -c '"name":"Agent"'` over the kept trace; hidden tests are the case's `hidden/` tests on the final workspace.

| Case | Lead | `Agent` calls | Hidden tests | Cost | Time | Data |
| --- | --- | --- | --- | --- | --- | --- |
| heldout-build-split-big-batch | Sonnet 5.5 | 6 | 43 of 43 | $0.81 | 300 s, timed out, all graders match | `evals-cost/data/20261211T230104Z-claude-sonnet-5-5-skill-heldout-build-split.json` |
| heldout-build-type-callers | Sonnet 5.5 | 2 | 17 of 17 | $0.72 | 152 s | `evals-cost/data/20261211T230617Z-claude-sonnet-5-5-skill-heldout-build-type.json` |
| heldout-build-diff-edge-cases | Sonnet 5.5 | 3 | 18 of 18 | $0.31 | 300 s, timed out, all graders match | `evals-cost/data/20261211T230851Z-claude-sonnet-5-5-skill-heldout-build-diff.json` |
| heldout-build-split-big-batch | Opus 5.5 high | 6 | 43 of 43 | $0.84 | 300 s, timed out, all graders match | `evals-cost/data/20261211T145616Z-claude-opus-5-5-high-heldout-build-split.json` |

The bench counted the two Sonnet runs and the Opus run that hit the 300 s limit as passed, because every grader matched when the time ran out. One run per case is not a pass rate: the table shows that the lead delegated and what the final workspace held, and says nothing about how often. The Opus run used the case files before two comment lines were dropped from the hidden tests of two cases, which is why its case hash differs from the Sonnet run of the same case.

Before this round the lead delegated in 0 of 62 runs; here it delegated in 4 of 4. The first Opus attempt loaded 0 cases and cost $0: one grader had invalid YAML.

## Same model: Opus 5.5 high

Stopped at the cost cap. The bossy run `20261212T195534Z-claude-opus-5-5-skill` (Claude Code 2.1.346, `--arm bossy --model claude-opus-5-5 --skill-effort --jobs 4 --max-cost-usd 9.5`) ended after 249 s with 53 of 54 runs done at $10.01: `small-typo-message` has 2 runs. No second run was made, so no saving is claimed.

The bare side is run `20261210T225609Z-claude-opus-5-5-high` (Claude Code 2.1.345), regraded with the current graders in `evals-cost/data/20261210T225609Z-claude-opus-5-5-high-regraded.json`. The bossy data is in `evals-cost/data/20261212T195534Z-claude-opus-5-5-skill.json`.

Ratios of bossy to bare over the 53 finished runs, from `node scripts/bench.mjs report` on those two files: geometric mean over 18 cases with a 95% bootstrap interval.

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| geometric mean | 1.23x [1.17, 1.28] n=18 | 1.27x [1.16, 1.37] n=18 | 1.20x [1.08, 1.35] n=18 | 1.22x [1.07, 1.42] n=18 | 1.17x [1.05, 1.30] n=18 |

Passes: bossy 53 of 53, bare 50 of 54.

## Real repo: full-stack-fastapi-template @ cd83fc1

**NOT MET.** bossy costs 1.01x [0.92, 1.06] of bare over 3 tasks; the target was at most 0.9x. All arms Opus 5.5 high, 2 runs per task (weak statistics), so no saving is claimed.

Run `20261212T215222Z-claude-opus-5-5-interleaved`, Claude Code 2.1.346, `npm run bench -- --arm interleaved --runs 2 --max-cost-usd 8.7 --max-minutes 18`, on `fastapi/full-stack-fastapi-template` at `cd83fc10ca20393e9ee50e3005e170c6929e047e`. The three arms of each task and run start together. The control arm is the bare prompt plus "Delegate file searches to a Haiku subagent." with `Agent` allowed. Data: `evals-cost/data/20261212T215222Z-claude-opus-5-5-interleaved.json`.

Cost, output tokens and time are means per run; lines are the change to the workspace; Agent calls are summed over the 2 runs.

| Case | Arm | Passed | Cost | Output tokens | Time | Lines | Agent calls | Script calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fastapi-item-title-limit | bare | 2 of 2 | $0.2708 | 4047 | 40s | +15.5 -4 | 0 | 0 |
| fastapi-item-title-limit | control | 2 of 2 | $0.2377 | 10879 | 68s | +10 -4 | 2 | 0 |
| fastapi-item-title-limit | bossy | 2 of 2 | $0.2494 | 2868 | 28s | +11.5 -4 | 0 | 0 |
| fastapi-rename-user-lookup | bare | 2 of 2 | $0.1421 | 1073 | 14s | +14 -14 | 0 | 0 |
| fastapi-rename-user-lookup | control | 2 of 2 | $0.1910 | 5670 | 40s | +14 -14 | 2 | 0 |
| fastapi-rename-user-lookup | bossy | 2 of 2 | $0.1509 | 1033 | 13s | +14 -14 | 0 | 0 |
| fastapi-superuser-routes | bare | 2 of 2 | $0.2031 | 2141 | 19s | +28.5 -0 | 0 | 0 |
| fastapi-superuser-routes | control | 2 of 2 | $0.2325 | 9542 | 56s | +31.5 -0 | 2 | 0 |
| fastapi-superuser-routes | bossy | 2 of 2 | $0.2132 | 2239 | 20s | +25.5 -0 | 0 | 0 |

- bossy / bare cost: 1.01x [0.92, 1.06] n=3.
- control / bare cost: 1.11x [0.88, 1.34] n=3.
- The bossy lead made 0 Agent calls in 6 of 6 runs, so this run does not measure what delegation saves.

Small tasks, 3 cases, 2 runs (weak): bossy costs 1.20x [1.08, 1.36] of bare, with 6 of 6 passes against 9 of 9.

| Case | bare cost | bossy cost | Ratio |
| --- | --- | --- | --- |
| small-rename | $0.121 | $0.165 | 1.36x |
| small-docs-update | $0.164 | $0.189 | 1.16x |
| change-config-default | $0.182 | $0.197 | 1.08x |

The bare side of the small tasks is not interleaved: it is run `20261210T225609Z-claude-opus-5-5-high` (Claude Code 2.1.345), regraded in `evals-cost/data/20261210T225609Z-claude-opus-5-5-high-regraded.json`. The bossy data is in `evals-cost/data/20261212T215802Z-claude-opus-5-5-high.json`, `evals-cost/data/20261212T215834Z-claude-opus-5-5-high.json` and `evals-cost/data/20261212T215917Z-claude-opus-5-5-high.json` (`--arm bossy --effort high --runs 2`). Medians per case, geometric mean with a 95% bootstrap interval, from `node scripts/bench.mjs report`. bossy made 0 Agent calls and 0 script calls.

A first attempt (`20261212T214819Z`) was void and cost $1.29: the eval tool refused the symlinked `repos` directory in the bare and control targets, so only bossy ran. All paid runs together cost $6.17, that attempt included.

## Pinned lead @ d1466c001

Run `20261212T232457Z-leads`: `node scripts/bench.mjs run --arm leads --yes`, 2026-12-12, Claude Code 2.1.346, 3 fastapi tasks written by the bossy author, 3 runs per task, one prompt each. `bossy` is `/bossy:orchestrate` started in an Opus 5.5 session with no effort set; its skill pins the lead on Sonnet 5.5 at effort medium. The other arms are bare Claude Code. Cost, output tokens and time are means per run; Agent calls are summed over the 3 runs.

| Case | Arm | Passed | Cost | Output tokens | Time | Agent calls | Lead models | Worker models |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fastapi-item-title-limit | bossy | 3 of 3 | $0.1129 | 2195 | 18s | 0 | claude-sonnet-5-5 | none |
| fastapi-item-title-limit | opus-xhigh | 3 of 3 | $0.5005 | 8452 | 87s | 0 | claude-opus-5-5 | none |
| fastapi-item-title-limit | opus-medium | 3 of 3 | $0.2019 | 1606 | 19s | 0 | claude-opus-5-5 | none |
| fastapi-item-title-limit | sonnet-medium | 3 of 3 | $0.1070 | 2131 | 17s | 0 | claude-sonnet-5-5 | none |
| fastapi-rename-user-lookup | bossy | 3 of 3 | $0.0790 | 1230 | 13s | 0 | claude-sonnet-5-5 | none |
| fastapi-rename-user-lookup | opus-xhigh | 3 of 3 | $0.1941 | 2078 | 27s | 0 | claude-opus-5-5 | none |
| fastapi-rename-user-lookup | opus-medium | 3 of 3 | $0.1300 | 823 | 11s | 0 | claude-opus-5-5 | none |
| fastapi-rename-user-lookup | sonnet-medium | 3 of 3 | $0.0615 | 698 | 10s | 0 | claude-sonnet-5-5 | none |
| fastapi-superuser-routes | bossy | 3 of 3 | $0.0847 | 1611 | 13s | 0 | claude-sonnet-5-5 | none |
| fastapi-superuser-routes | opus-xhigh | 3 of 3 | $0.2476 | 2737 | 26s | 0 | claude-opus-5-5 | none |
| fastapi-superuser-routes | opus-medium | 3 of 3 | $0.1661 | 1738 | 18s | 0 | claude-opus-5-5 | none |
| fastapi-superuser-routes | sonnet-medium | 3 of 3 | $0.0811 | 1712 | 15s | 0 | claude-sonnet-5-5 | none |

- bossy / opus-xhigh cost: 0.30x [0.22, 0.37] n=3
- bossy / opus-xhigh output tokens: 0.38x [0.25, 0.56] n=3
- bossy / opus-xhigh time: 0.36x [0.23, 0.50] n=3
- bossy / opus-medium cost: 0.53x [0.51, 0.54] n=3
- bossy / opus-medium output tokens: 1.06x [0.93, 1.39] n=3
- bossy / opus-medium time: 0.91x [0.76, 1.00] n=3
- bossy / sonnet-medium cost: 1.09x [1.05, 1.13] n=3
- bossy / sonnet-medium output tokens: 1.09x [1.02, 1.15] n=3
- bossy / sonnet-medium time: 1.00x [0.87, 1.10] n=3
- Sonnet 5.5 medium: bossy costs 1.09x (9% more), 9/9 vs 9/9.

COMPLETE

Ratios are bossy over the bare arm: medians per case, geometric mean over the 3 cases with a 95% bootstrap interval. The bossy lead made 0 Agent calls in 9 of 9 runs, so this run measures neither delegation nor the judgment floor, and it has no follow-up turn. Data: `evals-cost/data/sonnet-lead-usage.json`, `node scripts/bench.mjs report evals-cost/data/sonnet-lead-usage.json`. The runs cost $5.90; the dry run had estimated $9.23.

## Lead models, 2026-12-17

Runs `20261217T123332Z-leads`, `20261217T123847Z-leads`, `20261217T124610Z-leads`, `20261217T125333Z-leads` and `20261217T125941Z-leads`: `node scripts/bench.mjs run --arm leads --yes --runs 1 --jobs 8`, Claude Code 2.1.351, the 9 heldout cases, 2 runs per case and arm.
Each heldout case comes from a real session of 2 to 7 December and is graded by its file graders, the `tests-pass` trace grader and its hidden tests.
`bossy-sonnet` and `bossy` are `/bossy:orchestrate` in a session on Sonnet 5.5 or Opus 5.5 at effort medium; the other two arms are bare Claude Code at effort medium.

| Lead | Passed | Cost of 18 runs | Cost per passed run | bossy-sonnet costs |
| --- | --- | --- | --- | --- |
| bossy, Sonnet 5.5 medium lead | 16/18 | $3.91 | $0.24 [0.13, 0.39] | |
| Sonnet 5.5 medium alone | 16/18 | $2.29 | $0.14 [0.09, 0.23] | 1.71x [1.36, 2.19] |
| Opus 5.5 medium alone | 16/18 | $5.59 | $0.35 [0.21, 0.57] | 0.70x [0.58, 0.84] |
| bossy, Opus 5.5 medium lead | 15/18 | $7.64 | $0.51 [0.29, 0.85] | 0.48x [0.40, 0.54] |

Without heldout-free-returns (8 cases), bossy-sonnet costs 1.74x [1.37, 2.25] per passed run of Sonnet 5.5 medium alone.
Limits: 2 runs per case and 9 cases, so a pass rate is only a rough sign; costs are list prices as `claude` reports them.

- Cost per passed run is the summed cost over the summed passes; intervals are 95% from 4000 resamples of the cases.
- The first round was a pilot read run by run. It found two grader faults, fixed before the second round, and its 36 runs were graded again with the fixed graders from the kept traces and diffs.
- Fault 1: a hidden test of `heldout-build-type-callers` summed a USD and a EUR line into one total, while the prompt says everything is in USD. It failed both Opus arms. The test now uses two USD lines.
- Fault 2: `tests-pass` needed an Edit or Write on a named file. It failed runs that changed the files through a node or python script with every hidden test passing (`heldout-build-split-big-batch` and `heldout-user-turns`, both Sonnet 5.5 medium alone). It now accepts any change followed by a test run with fail 0.
- Kept: the hidden test of `heldout-free-returns` that reads "30 dagen bedenktijd" as a returns period. Only Opus 5.5 medium alone passed it, once.
- The real failures: in `heldout-build-split-big-batch` both Opus arms made the fallback of the typed helpers required in 1 of 2 runs; the prompt says only the helpers that need one take more.
- bossy on Opus started a reviewer or checker on the build cases and on `heldout-commit-mention`, where the reviewer found real false allows; the graders give that no credit.
- The runs cost $19.42. Data: `evals-cost/data/20261217T1*-leads-usage.json`; the 4 pilot runs that pass after the regrade read `passed: false` there.

| Case | Arm | Passed | Cost | Time |
| --- | --- | --- | --- | --- |
| heldout-build-diff-edge-cases | bossy-sonnet | 2 of 2 | $0.3505 | 125s |
| heldout-build-diff-edge-cases | sonnet-medium | 2 of 2 | $0.1619 | 61s |
| heldout-build-diff-edge-cases | opus-medium | 2 of 2 | $0.4731 | 131s |
| heldout-build-diff-edge-cases | bossy | 2 of 2 | $0.5797 | 151s |
| heldout-build-split-big-batch | bossy-sonnet | 2 of 2 | $0.5599 | 162s |
| heldout-build-split-big-batch | sonnet-medium | 2 of 2 | $0.3842 | 105s |
| heldout-build-split-big-batch | opus-medium | 1 of 2 | $0.7395 | 149s |
| heldout-build-split-big-batch | bossy | 1 of 2 | $0.9422 | 202s |
| heldout-build-type-callers | bossy-sonnet | 2 of 2 | $0.4338 | 81s |
| heldout-build-type-callers | sonnet-medium | 2 of 2 | $0.1422 | 32s |
| heldout-build-type-callers | opus-medium | 2 of 2 | $0.4478 | 84s |
| heldout-build-type-callers | bossy | 2 of 2 | $0.7525 | 143s |
| heldout-commit-mention | bossy-sonnet | 2 of 2 | $0.1436 | 36s |
| heldout-commit-mention | sonnet-medium | 2 of 2 | $0.0989 | 17s |
| heldout-commit-mention | opus-medium | 2 of 2 | $0.2310 | 35s |
| heldout-commit-mention | bossy | 2 of 2 | $0.5075 | 108s |
| heldout-dedupe-source | bossy-sonnet | 2 of 2 | $0.0903 | 19s |
| heldout-dedupe-source | sonnet-medium | 2 of 2 | $0.0844 | 13s |
| heldout-dedupe-source | opus-medium | 2 of 2 | $0.1923 | 27s |
| heldout-dedupe-source | bossy | 2 of 2 | $0.2314 | 31s |
| heldout-free-returns | bossy-sonnet | 0 of 2 | $0.0944 | 18s |
| heldout-free-returns | sonnet-medium | 0 of 2 | $0.0731 | 12s |
| heldout-free-returns | opus-medium | 1 of 2 | $0.1974 | 35s |
| heldout-free-returns | bossy | 0 of 2 | $0.2199 | 37s |
| heldout-rule-cap | bossy-sonnet | 2 of 2 | $0.1003 | 20s |
| heldout-rule-cap | sonnet-medium | 2 of 2 | $0.0656 | 9s |
| heldout-rule-cap | opus-medium | 2 of 2 | $0.1614 | 23s |
| heldout-rule-cap | bossy | 2 of 2 | $0.1849 | 26s |
| heldout-stdin-epipe | bossy-sonnet | 2 of 2 | $0.0862 | 16s |
| heldout-stdin-epipe | sonnet-medium | 2 of 2 | $0.0643 | 9s |
| heldout-stdin-epipe | opus-medium | 2 of 2 | $0.2006 | 45s |
| heldout-stdin-epipe | bossy | 2 of 2 | $0.2045 | 39s |
| heldout-user-turns | bossy-sonnet | 2 of 2 | $0.0950 | 17s |
| heldout-user-turns | sonnet-medium | 2 of 2 | $0.0682 | 10s |
| heldout-user-turns | opus-medium | 2 of 2 | $0.1519 | 21s |
| heldout-user-turns | bossy | 2 of 2 | $0.1951 | 29s |

## Hard-case screening, 2026-12-13

Screening: 5 hard cases, bare Sonnet 5.5 medium, 1 run each, $0.46. Hidden tests passed 5 of 5 (16/16, 10/10, 10/10, 10/10, 10/10), so escalation could not be measured: no escalation check and no main run.

2 of the 5 cases (`hard-password-policy`, `hard-sort-items`) failed only the `change-then-tests-pass` trace grader, because Sonnet did not run `npm test`. Run `20261213T010114Z-claude-sonnet-5-5-medium`; its raw data is not committed. The case folders were removed because every case passed.

## SWE-bench Verified screening, 2026-12-13

3 SWE-bench Verified tasks rated "1-4 hours", picked by a seed-1 shuffle of the django, sympy, pytest and sphinx rows, 1 run each.
Repos run natively with uv, no Docker; the hidden grader applies the dataset's `test_patch` and needs every FAIL_TO_PASS and PASS_TO_PASS test.

| Task | bossy | bossy cost | bossy time | Opus 5.5 xhigh alone | Opus cost | Opus time |
| --- | --- | --- | --- | --- | --- | --- |
| django-11400 | pass (2/2) | $0.111 | 34s | not run | | |
| pytest-10356 | fail (1/2) | $0.119 | 26s | pass (2/2) | $0.532 | 272s |
| sympy-17630 | fail (1/2) | $0.101 | 20s | pass (2/2) | $0.566 | 158s |

- bossy: `node scripts/bench.mjs run --arm bossy --skill-effort --runs 1 --jobs 3 --case 'swe-*' --keep-traces --max-cost-usd 10 --yes`; raw usage `evals-cost/data/20261213T131325Z-claude-opus-5-5-skill.json`.
- Opus: `node scripts/bench.mjs run --arm bare --model claude-opus-5-5 --effort xhigh --runs 1 --jobs 2 --case 'swe-*' --keep-traces --max-cost-usd 6 --yes`; raw usage `evals-cost/data/20261213T131705Z-claude-opus-5-5-xhigh.json`.
- The bossy lead stayed on Sonnet 5.5 with 0 Agent calls in every run, so no Opus worker ran.
- pytest-10356: the lead's own new test passed at once, so no proof failed and Escalate never started.
- sympy-17630: the first proof failed on the lead's own edit, the fixed rerun passed (`handOff: 1 fails -> none`), and Escalate starts only at the second failure.
- pytest-10356: the fix walks `reversed(obj.__mro__)`, so marks come in the wrong order for `test_mark_mro`.
- sympy-17630: the fix patches `_blockmul`, a symptom; the cause is in `matexpr.py`, so `test_zero_matrix_add` still fails.
- SWE-bench Verified is probably contaminated: its issues and fixes are public GitHub history from before both models were trained.
- On pytest-10356 the bossy patch matches the reference fix almost line for line, so pass rates here are an upper bound for unseen code.
- A blind Opus 5.5 medium checker, given the issue and the diff, passed all 3 bossy diffs, both failures included, so a review step would not have escalated.
- The cases read repos and Pythons from a local scratch folder, which is deleted; they are not committed.

## Fixed overhead, 2026-12-13

One turn, the prompt "Answer only: ok", Sonnet 5.5 medium (`CLAUDE_CODE_EFFORT_LEVEL=medium`), 1 run per configuration, plugin 5.2.2 (fbc5acffe).
The 4 one-line cases were not committed; they live in a scratch folder, and each ran through `claude plugin eval` in its own sealed home.
Tokens are the `usage` of the first assistant message in each kept trace (`--keep-temp`).

| Configuration | Input | Cache write | Cache read | First request total | Cost |
| --- | --- | --- | --- | --- | --- |
| No plugin, tools `Read` only (no Agent, no Skill) | 2 | 18,101 | 0 | 18,103 | $0.072 |
| No plugin, tools `Read`, `Agent`, `Skill` | 2 | 18,184 | 0 | 18,186 | $0.073 |
| bossy, plain prompt, same 3 tools | 2 | 10,556 | 8,218 | 18,776 | $0.043 |
| bossy, `/bossy:orchestrate Answer only: ok` | 2 | 11,626 | 8,218 | 19,846 | $0.047 |

Commands, run from the scratch folder:

- No plugin: a target folder holding only `bare/<case>/` (`prompt.md`, `case.yaml`, one regex grader), the way `scripts/bench.mjs` builds its bare arm (`pluginlessTarget`, `evalArgs`): `claude plugin eval . --eval-dir bare --scaffold --trust-plugin --no-publish --keep-temp --model claude-sonnet-5-5 --allow-tools Bash Edit Write Agent Skill --output-dir <out> --runs 1 -j 2`.
- bossy: a `git archive` copy of the checkout with the cases in `ohead/`, run the same way with `--eval-dir ohead --ablation none`. The case's own `allowed_tools` decides whether the model sees Agent and Skill.

Split of the 1,653 tokens, the median extra first-request cache write of bossy over bare in `evals-cost/data/sonnet-lead-usage.json` (compare first request totals here, since the cache split depends on what was already warm):

| Part | Tokens | How |
| --- | --- | --- |
| Agent and Skill tool definitions | +83 | no plugin with tools minus without tools |
| The plugin itself, before any command (skill and agent listings, hooks) | +590 | bossy plain minus no plugin with tools |
| `/bossy:orchestrate`: skill body and the printed orchestrator prompt | +1,070 | bossy `/bossy:orchestrate` minus bossy plain |
| Whole bossy `/bossy:orchestrate` over the bare case with tools | +1,660 | 19,846 minus 18,186, against 1,653 in the usage file |

- The two figures agree (1,660 against 1,653), so the extra first request cache write comes from the plugin listing (about a third) and the orchestrate prompt (about two thirds).
- The text estimate in the earlier analysis (about 700 tokens at 4 characters per token) is lower than the measured 1,660, so that estimate undercounts.
- Both bossy runs read 8,218 tokens from the cache (a prefix warmed by the earlier runs), so their cost is lower than the two no-plugin runs; compare the totals, not the cost column.
- Limits: 1 run per configuration, one prompt, and the first request only; a real task adds the same prefix to every later request as a cache read.
- Spend: $0.24 at list price, above the $0.10 the plan allowed, because a single first request already costs $0.04 to $0.07 and the cases needed 4 runs; a first attempt capped at $0.05 did not stop its runs in flight.

## Task sizes, 2026-12-16

`/bossy:orchestrate` and bare Claude Code on Sonnet 5.5 at effort high, and plan mode on `opusplan` at effort high.
Hidden tests graded every run. The runs per cell are the number after the slash. Cost is a ratio of the mean cost per run.

bossy cost 0.35x to 0.58x of plan mode (`opusplan`) and 1.05x to 1.96x of Sonnet 5.5 high alone.
The large feature counts only the 2 bossy runs after a fix to `/bossy:orchestrate`; the 2 runs before it also passed but cost 1.42x of plan mode.
Over two fresh sessions bossy passed 3/3 and Sonnet 5.5 high alone 0/3, at 1.24x the cost.

| Task | bossy passed | Plan mode passed | Sonnet 5.5 high passed | Cost vs plan mode | Cost vs Sonnet 5.5 high |
| --- | --- | --- | --- | --- | --- |
| Small fix | 3/3 | 1/3 | 3/3 | 0.58x | 1.63x |
| Feature | 2/2 | 2/2 | 2/2 | 0.47x | 1.49x |
| Large feature | 2/2 | 2/2 | 2/2 | 0.57x | 1.96x |
| 40 modules | 1/2 | 2/2 | 0/1 | 0.35x | 1.05x |
| 40 modules, two fresh sessions | 3/3 | not run | 0/3 | not run | 1.24x |

The README and the honest numbers page quote these lines:

bossy finished the job correctly in 3 of 3 runs. Sonnet 5.5 high alone managed 0 of 3.
bossy cost 1.24x as much as Sonnet 5.5 high alone here.
On three one-session tasks bossy cost 0.47x to 0.58x of plan mode (`opusplan`).
The 0.35x is on 40 modules, where bossy passed 1 of 2 runs and plan mode 2 of 2.
On 40 modules in one session bossy passed 1 of 2 and Sonnet 5.5 high alone 0 of 1: too few runs to tell.
bossy cost 1.05x to 1.96x of Sonnet 5.5 high alone in these one-session runs.

| One-session task | Cost vs plan mode | bossy passed | Plan mode passed |
| --- | --- | --- | --- |
| Small fix | **0.58x** | 3/3 | 1/3 |
| Feature | **0.47x** | 2/2 | 2/2 |
| Large feature | **0.57x** | 2/2 | 2/2 |

Mean cost per run:

| Task | bossy | Plan mode | Sonnet 5.5 high |
| --- | --- | --- | --- |
| Small fix | $0.198 | $0.343 | $0.122 |
| Feature | $0.192 | $0.409 | $0.129 |
| Large feature | $0.306 | $0.537 | $0.156 |
| 40 modules | $0.279 | $0.789 | $0.266 |
| 40 modules, two fresh sessions | $0.689 | not run | $0.555 |

- Small fix: `evals-cost/heldout-free-returns`. Feature: `evals/build-late-fees`. Large feature: the request behind `evals/build-unrunnable-plan`, without its plan. 40 modules: `evals-cost/heldout-build-split-big-batch`.
- Two fresh sessions: day 1 does part of the 40 modules, day 2 starts with no memory and finishes them.
- All 3 bare runs missed the version number agreed on day 1; 1 of them also left 2 modules on the old helper. bossy had written the number down, in a plan (2 runs) or in a commit message (1 run).
- Limits: 1 to 3 runs per cell, 1 task per size, no intervals, and one forgotten agreement decides most of the two-session result.
- Measured before `/bossy:spec` and `/bossy:build` were trimmed; not rerun since.
- Data: `evals-cost/data/task-sizes-20261216.json`.
