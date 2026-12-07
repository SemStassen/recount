import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    globalSetup: ["@recount/db/tests/harness/postgres-setup"],
  },
});
