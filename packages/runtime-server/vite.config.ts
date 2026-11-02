import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Each PGlite worker starts a WASM database. Bound contention within the 5-second test budget.
    maxWorkers: 2,
    // Tests share imported modules. Lint forbids module-level mutable state, and each test gets its own database.
    isolate: false,
    globalSetup: [
      "@recount/db/tests/harness/pglite-setup",
      "@recount/db/tests/harness/postgres-setup",
    ],
  },
});
