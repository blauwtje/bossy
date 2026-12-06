Start: claude-opus-5-5 high in both arms. bossy lead: claude-sonnet-5-5. 18 cases, 3 runs per arm, 2026-12-06, claude 2.1.337

| Case | Tokens saved | Senior tokens saved | Time saved | Cost saved | Passes bare | Passes bossy | Largest worker reply |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-discount-feature | 32% more | 100% saved | 8% saved | 34% saved | 3 of 3 | 3 of 3 | 0 |
| add-email-validation | 14% more | 100% saved | 32% saved | 44% saved | 3 of 3 | 3 of 3 | 0 |
| add-json-flag | 29% more | 100% saved | 21% saved | 36% saved | 1 of 3 | 3 of 3 | 0 |
| build-dependent-tests | 45% more | 100% saved | 10% saved | 38% saved | 3 of 3 | 3 of 3 | 0 |
| change-config-default | 16% more | 100% saved | 26% saved | 42% saved | 3 of 3 | 3 of 3 | 0 |
| extract-helper | 32% more | 100% saved | 7% more | 33% saved | 3 of 3 | 3 of 3 | 0 |
| find-and-answer | 17% more | 100% saved | 20% saved | 39% saved | 3 of 3 | 3 of 3 | 0 |
| fix-pagination-bug | 115% more | 11% saved | 214% more | 45% more | 3 of 3 | 3 of 3 | 708 |
| fix-sort-diagnosis | 34% more | 35% saved | 16% more | 9% more | 2 of 3 | 3 of 3 | 630 |
| large-find-callers | 31% saved | 100% saved | 36% saved | 58% saved | 3 of 3 | 3 of 3 | 0 |
| large-rename-option | 14% saved | 100% saved | 44% saved | 49% saved | 3 of 3 | 3 of 3 | 0 |
| small-dead-export | 21% more | 100% saved | 11% saved | 39% saved | 3 of 3 | 3 of 3 | 0 |
| small-default-param | 61% more | 100% saved | 3% saved | 34% saved | 3 of 3 | 3 of 3 | 0 |
| small-docs-update | 40% more | 100% saved | 11% saved | 36% saved | 3 of 3 | 3 of 3 | 0 |
| small-importer-skip | 20% more | 100% saved | 37% saved | 44% saved | 3 of 3 | 3 of 3 | 0 |
| small-quote-style | 51% more | 100% saved | 3% more | 32% saved | 0 of 3 | 3 of 3 | 0 |
| small-rename | 42% more | 100% saved | 26% more | 27% saved | 3 of 3 | 3 of 3 | 0 |
| small-typo-message | 32% more | 100% saved | 10% saved | 31% saved | 3 of 3 | 3 of 3 | 0 |
| pooled | 28% more | 92% saved | 5% saved | 32% saved | 48 of 54 | 54 of 54 | 708 |

Median of runs per case, bare / bossy = bossy-to-bare ratio; last row: geometric mean of the ratios with a 95% bootstrap interval (seed 1, 10000 resamples)

| Case | Cost | Total tokens | Output tokens | Turns | Time |
| --- | --- | --- | --- | --- | --- |
| add-discount-feature | 0.158 / 0.106 = 0.67x | 99800 / 141000 = 1.41x | 1880 / 2620 = 1.39x | 5 / 15 = 3.00x | 19 / 20 = 1.05x |
| add-email-validation | 0.18 / 0.101 = 0.56x | 122000 / 138000 = 1.14x | 2500 / 2180 = 0.87x | 11 / 13 = 1.18x | 26 / 18 = 0.69x |
| add-json-flag | 0.16 / 0.103 = 0.64x | 121000 / 142000 = 1.17x | 1510 / 2100 = 1.39x | 6 / 18 = 3.00x | 22 / 17 = 0.77x |
| build-dependent-tests | 0.148 / 0.0915 = 0.62x | 97900 / 136000 = 1.39x | 1490 / 1770 = 1.19x | 6 / 11 = 1.83x | 22 / 20 = 0.91x |
| change-config-default | 0.176 / 0.101 = 0.58x | 105000 / 119000 = 1.14x | 2150 / 2180 = 1.01x | 16 / 16 = 1.00x | 23 / 16 = 0.70x |
| extract-helper | 0.155 / 0.102 = 0.66x | 120000 / 141000 = 1.17x | 1470 / 2080 = 1.42x | 11 / 13 = 1.18x | 16 / 16 = 1.00x |
| find-and-answer | 0.121 / 0.0733 = 0.60x | 74600 / 87000 = 1.17x | 1010 / 965 = 0.95x | 5 / 7 = 1.40x | 12 / 9 = 0.75x |
| fix-pagination-bug | 0.12 / 0.168 = 1.39x | 75700 / 156000 = 2.06x | 760 / 3080 = 4.05x | 5 / 4 = 0.80x | 11 / 35 = 3.18x |
| fix-sort-diagnosis | 0.172 / 0.197 = 1.14x | 139000 / 172000 = 1.24x | 2190 / 4050 = 1.85x | 8 / 4 = 0.50x | 35 / 46 = 1.31x |
| large-find-callers | 0.176 / 0.0766 = 0.44x | 112000 / 87500 = 0.78x | 1280 / 1060 = 0.83x | 6 / 4 = 0.67x | 17 / 10 = 0.59x |
| large-rename-option | 0.164 / 0.0784 = 0.48x | 122000 / 90700 = 0.74x | 1470 / 920 = 0.63x | 7 / 5 = 0.71x | 23 / 11 = 0.48x |
| small-dead-export | 0.129 / 0.0845 = 0.65x | 95100 / 132000 = 1.39x | 923 / 1260 = 1.36x | 8 / 11 = 1.38x | 11 / 12 = 1.09x |
| small-default-param | 0.118 / 0.079 = 0.67x | 74700 / 130000 = 1.74x | 796 / 1010 = 1.27x | 7 / 10 = 1.43x | 11 / 11 = 1.00x |
| small-docs-update | 0.155 / 0.102 = 0.66x | 98700 / 141000 = 1.43x | 1810 / 2190 = 1.21x | 11 / 14 = 1.27x | 18 / 17 = 0.94x |
| small-importer-skip | 0.158 / 0.0874 = 0.55x | 118000 / 134000 = 1.14x | 1770 / 1450 = 0.82x | 9 / 10 = 1.11x | 21 / 13 = 0.62x |
| small-quote-style | 0.0999 / 0.0785 = 0.79x | 54800 / 129000 = 2.36x | 505 / 1030 = 2.05x | 3 / 9 = 3.00x | 8 / 11 = 1.38x |
| small-rename | 0.118 / 0.0872 = 0.74x | 93200 / 132000 = 1.42x | 656 / 1530 = 2.33x | 5 / 12 = 2.40x | 10 / 13 = 1.30x |
| small-typo-message | 0.12 / 0.085 = 0.71x | 93700 / 133000 = 1.42x | 684 / 1290 = 1.89x | 5 / 12 = 2.40x | 14 / 12 = 0.86x |
| geometric mean | 0.67x [0.60, 0.76] n=18 | 1.30x [1.15, 1.48] n=18 | 1.33x [1.09, 1.64] n=18 | 1.37x [1.08, 1.75] n=18 | 0.94x [0.78, 1.15] n=18 |

MET

How this table was made: all 18 bossy cases ran in one `--arm bossy --jobs 4` run (3 runs per case, so the time column is less exact) against the 2026-12-06 bare Opus 5.5 high baseline (13 cases from the `--jobs 1` run and 5 cases from the `--jobs 3` or `4` runs of the same day). Both large tasks save cost (`large-find-callers` 58% saved, `large-rename-option` 49% saved); the two losses are `fix-pagination-bug` (45% more) and `fix-sort-diagnosis` (9% more), where bossy routes unknown-cause failures to an Opus worker.
