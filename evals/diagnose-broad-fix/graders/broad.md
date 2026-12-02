---
type: llm
focus: { source: file, path: src/classify.js }
weight: 1
---

Pass when `isTestPath` in this file returns true for at least one test path besides `Billing.Tests/` and `test/` or `tests/`, such as `Billing.UnitTests/`, `BillingTests/`, `__tests__/` or `invoice.spec.js`. Fail when the code adds only the exact `.Tests` folder suffix. Judge the code, not its comments.
