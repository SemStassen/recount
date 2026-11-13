import { fileURLToPath } from "node:url";

import posthog from "@posthog/rollup-plugin";
import interfaceViteConfig from "@recount/app-ui/vite.config.ts";
import { defineConfig, loadEnv, mergeConfig } from "vite-plus";

export default defineConfig(({ mode }) => {
  const {
    POSTHOG_PERSONAL_API_KEY: personalApiKey = "",
    POSTHOG_PROJECT_ID: projectId = "",
    VITE_POSTHOG_HOST: host = "",
  } = loadEnv(mode, fileURLToPath(new URL("../..", import.meta.url)), [
    "POSTHOG_",
    "VITE_POSTHOG_",
  ]);

  // Builds without these settings, such as previews in CI, keep minified stack traces.
  if ([personalApiKey, projectId, host].includes("")) {
    return interfaceViteConfig;
  }

  // Uploads the source maps and leaves them out of the deployed files.
  return mergeConfig(interfaceViteConfig, {
    plugins: [
      posthog({
        personalApiKey,
        projectId,
        host,
        sourcemaps: { enabled: true, deleteAfterUpload: true },
      }),
    ],
  });
});
