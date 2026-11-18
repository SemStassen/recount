# Native engine coverage

This directory retains the Rust behavioral-flow map. It is an inventory of declared tests and platform claims, not proof of executed coverage. The Tauri-only aggregate report and its missing frontend report input have been retired.

From `apps/desktop/native/screenpipe`:

```sh
bun coverage/scripts/generate-core-engine-coverage-report.ts
bun coverage/scripts/generate-core-engine-coverage-report.ts --check
```

`core-engine-map.json` owns the flow mapping; the generator writes `CORE.md`. Run the [parent native checks](../../../scripts/screenpipe/AGENTS.md) for executed verification.

For optional line/branch measurement, supply a locally produced summary:

```sh
cargo llvm-cov --workspace --summary-only --output-format json > coverage/core-llvm-cov-summary.json
bun coverage/scripts/generate-core-engine-coverage-report.ts --llvm-cov-summary coverage/core-llvm-cov-summary.json
```

Retained `scripts/legacy-verification/e2e` files mix collector checks and hardware/OS automation. They are historical manual fixtures, outside `ready:all`; inspect the selected suite before running it. Native Rust tests and Recount's recorder tests remain the maintained verification entry points.
