import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Each PGlite worker starts a WASM database. Bound contention within the 5-second test budget.
    maxWorkers: 2,
    // Safe because lint forbids module-level mutable state and each test gets its own database.
    isolate: false,
    globalSetup: [
      "@recount/db/tests/harness/pglite-setup",
      "@recount/db/tests/harness/postgres-setup",
    ],
    alias: {
      "cloudflare:workers": new URL(
        "tests/harness/cloudflare-workers.ts",
        import.meta.url
      ).pathname,
    },
    // Node loads an external package without the alias above, so Vite transforms this one.
    server: { deps: { inline: ["@cloudflare/codemode"] } },
  },
});
