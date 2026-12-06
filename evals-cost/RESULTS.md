Start: claude-opus-5-5 high in both arms. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-06, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 9% more | 100% saved | 14% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 10% more | 100% saved | 23% saved | 44% saved | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 29% more | 100% saved | 16% saved | 39% saved | 1 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 73% more | 100% saved | 7% more | 32% saved | 3 of 3 | 3 of 3 | 0 |
| change-config-default | 9% more | 100% saved | 18% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 25% more | 100% saved | 7% more | 34% saved | 3 of 3 | 3 of 3 | 0 |
| find-and-answer | 31% more | 100% saved | 6% more | 32% saved | 3 of 3 | 3 of 3 | 0 |
| fix-pagination-bug | 18% more | 100% saved | 3% saved | 36% saved | 3 of 3 | 3 of 3 | 0 |
| fix-sort-diagnosis | 16% more | 100% saved | 46% saved | 43% saved | 2 of 3 | 3 of 3 | 0 |
| large-find-callers | 27% saved | 100% saved | 26% saved | 53% saved | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 157% more | 54% saved | 208% more | 68% more | 3 of 3 | 3 of 3 | 474 |
| small-dead-export | 33% more | 100% saved | 14% more | 35% saved | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 67% more | 100% saved | 15% more | 27% saved | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 10% more | 100% saved | 12% saved | 40% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 47% more | 100% saved | 2% saved | 35% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 26% more | 100% saved | 3% saved | 35% saved | 0 of 3 | 3 of 3 | 0 |
| small-rename | 28% more | 100% saved | 19% more | 29% saved | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 11% more | 100% saved | 17% saved | 33% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 31% more | 97% saved | 2% more | 31% saved | 48 of 54 | 54 of 54 | 474 |

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.158 / 0.09 = 0.57x | 99800 / 114000 = 1.14x | 1880 / 1680 = 0.89x | 5 / 5 = 1.00x | 19 / 17 = 0.89x |
| add-email-validation | 0.18 / 0.104 = 0.58x | 122000 / 142000 = 1.17x | 2500 / 2340 = 0.93x | 11 / 11 = 1.00x | 26 / 19 = 0.73x |
| add-json-flag | 0.16 / 0.0976 = 0.61x | 121000 / 141000 = 1.17x | 1510 / 1760 = 1.17x | 6 / 11 = 1.83x | 22 / 18 = 0.82x |
| build-dependent-tests | 0.148 / 0.0993 = 0.67x | 97900 / 161000 = 1.65x | 1490 / 1950 = 1.31x | 6 / 12 = 2.00x | 22 / 24 = 1.09x |
| change-config-default | 0.176 / 0.104 = 0.59x | 105000 / 120000 = 1.14x | 2150 / 2460 = 1.14x | 16 / 16 = 1.00x | 23 / 18 = 0.78x |
| extract-helper | 0.155 / 0.0986 = 0.63x | 120000 / 138000 = 1.15x | 1470 / 2040 = 1.38x | 11 / 12 = 1.09x | 16 / 15 = 0.94x |
| find-and-answer | 0.121 / 0.0838 = 0.69x | 74600 / 91000 = 1.22x | 1010 / 1430 = 1.42x | 5 / 9 = 1.80x | 12 / 12 = 1.00x |
| fix-pagination-bug | 0.12 / 0.0765 = 0.64x | 75700 / 89500 = 1.18x | 760 / 836 = 1.10x | 5 / 5 = 1.00x | 11 / 11 = 1.00x |
| fix-sort-diagnosis | 0.172 / 0.106 = 0.62x | 139000 / 145000 = 1.05x | 2190 / 2080 = 0.95x | 8 / 13 = 1.63x | 35 / 19 = 0.54x |
| large-find-callers | 0.176 / 0.0801 = 0.46x | 112000 / 88700 = 0.79x | 1280 / 1260 = 0.99x | 6 / 5 = 0.83x | 17 / 11 = 0.65x |
| large-rename-option | 0.164 / 0.156 = 0.95x | 122000 / 237000 = 1.94x | 1470 / 4200 = 2.86x | 7 / 9 = 1.29x | 23 / 43 = 1.87x |
| small-dead-export | 0.129 / 0.0888 = 0.69x | 95100 / 136000 = 1.43x | 923 / 1420 = 1.54x | 8 / 11 = 1.38x | 11 / 14 = 1.27x |
| small-default-param | 0.118 / 0.0864 = 0.73x | 74700 / 135000 = 1.81x | 796 / 1260 = 1.58x | 7 / 12 = 1.71x | 11 / 13 = 1.18x |
| small-docs-update | 0.155 / 0.0947 = 0.61x | 98700 / 116000 = 1.18x | 1810 / 1860 = 1.03x | 11 / 12 = 1.09x | 18 / 17 = 0.94x |
| small-importer-skip | 0.158 / 0.102 = 0.65x | 118000 / 165000 = 1.40x | 1770 / 1940 = 1.10x | 9 / 11 = 1.22x | 21 / 20 = 0.95x |
| small-quote-style | 0.0999 / 0.0752 = 0.75x | 54800 / 109000 = 1.99x | 505 / 875 = 1.73x | 3 / 6 = 2.00x | 8 / 10 = 1.25x |
| small-rename | 0.118 / 0.0796 = 0.67x | 93200 / 110000 = 1.18x | 656 / 1130 = 1.71x | 5 / 9 = 1.80x | 10 / 11 = 1.10x |
| small-typo-message | 0.12 / 0.0826 = 0.69x | 93700 / 111000 = 1.19x | 684 / 1270 = 1.86x | 5 / 10 = 2.00x | 14 / 11 = 0.79x |
| geometric mean | 0.65x [0.61, 0.69] n=18 | 1.29x [1.16, 1.44] n=18 | 1.31x [1.15, 1.51] n=18 | 1.37x [1.20, 1.56] n=18 | 0.95x [0.84, 1.08] n=18 |

MET

How this table was made: the bossy arm for 13 cases is one `--arm bossy` run per case group (3 runs per case, `--jobs 4`, so the time column is less exact). Their bare arm is the bare half of the earlier run of the same day (`--jobs 1`). `find-and-answer`, `extract-helper`, `fix-pagination-bug`, `large-find-callers` and `large-rename-option` ran both arms in one run (`--jobs 3` or `4`), because their graders changed or they are new. The one loss is `large-rename-option`: the lead sent the rename to a worker, which cost 68% more than bare.
