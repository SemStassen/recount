import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Each PGlite worker starts a WASM database. Bound contention within the 5-second test budget.
    maxWorkers: 2,
    // Safe because lint forbids module-level mutable state and each test gets its own database.
    isolate: false,
    projects: [
      {
        extends: true,
        test: {
          name: "pglite",
          include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
          exclude: ["**/*.postgres.test.ts"],
          globalSetup: ["@recount/db/tests/harness/pglite-setup"],
        },
      },
      {
        extends: true,
        test: {
          name: "postgres",
          include: ["tests/**/*.postgres.test.ts"],
          globalSetup: [
            "@recount/db/tests/harness/pglite-setup",
            "@recount/db/tests/harness/postgres-setup",
          ],
        },
      },
    ],
  },
});
