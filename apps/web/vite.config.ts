import { fileURLToPath } from "node:url";

import posthog from "@posthog/rollup-plugin";
import interfaceViteConfig, { envDir } from "@recount/app-ui/vite.config.ts";
import { defineConfig, loadEnv, mergeConfig } from "vite-plus";

export default defineConfig(({ mode }) => {
  const {
    POSTHOG_PERSONAL_API_KEY = "",
    POSTHOG_PROJECT_ID = "",
    VITE_POSTHOG_HOST = "",
  } = loadEnv(mode, envDir, "");

  return mergeConfig(interfaceViteConfig, {
    plugins: [
      posthog({
        personalApiKey: POSTHOG_PERSONAL_API_KEY,
        projectId: POSTHOG_PROJECT_ID,
        host: VITE_POSTHOG_HOST,
        // Builds run from the repository root, where Bun links no posthog-cli binary.
        cliBinaryPath: fileURLToPath(
          import.meta.resolve("@posthog/cli/run-posthog-cli.js")
        ),
        sourcemaps: {
          enabled: POSTHOG_PERSONAL_API_KEY !== "" && POSTHOG_PROJECT_ID !== "",
        },
      }),
    ],
  });
});
