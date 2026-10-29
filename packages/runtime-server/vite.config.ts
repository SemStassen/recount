import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "pglite",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
          exclude: ["**/*.pg.test.ts"],
          globalSetup: ["@recount/db/tests/harness/pglite-setup"],
        },
      },
      {
        extends: true,
        test: {
          name: "postgres",
          include: ["tests/**/*.pg.test.ts"],
          globalSetup: ["@recount/db/tests/harness/postgres-setup"],
        },
      },
    ],
  },
});
