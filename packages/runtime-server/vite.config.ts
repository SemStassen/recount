import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Each PGlite worker starts a WASM database. Bound contention within the 5-second test budget.
    maxWorkers: 2,
    globalSetup: [
      "@recount/db/tests/harness/pglite-setup",
      "@recount/db/tests/harness/postgres-setup",
    ],
  },
});
