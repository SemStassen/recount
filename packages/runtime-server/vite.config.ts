import { defineConfig } from "vite-plus";

import { testTimeZone } from "../../tools/test-time-zone.ts";

export default defineConfig({
  test: {
    env: { TZ: testTimeZone },
    // Each PGlite worker starts a WASM database. Bound contention within the 5-second test budget.
    maxWorkers: 2,
    // Safe because lint forbids module-level mutable state and each test gets its own database.
    isolate: false,
    globalSetup: [
      "@recount/db/tests/harness/pglite-setup",
      "@recount/db/tests/harness/postgres-setup",
    ],
  },
});
