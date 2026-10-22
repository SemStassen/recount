import { fileURLToPath } from "node:url";

import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    globalSetup: [
      fileURLToPath(
        import.meta.resolve("@recount/db/tests/harness/pglite-setup")
      ),
    ],
  },
});
