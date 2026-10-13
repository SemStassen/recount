import interfaceViteConfig from "@recount/interface/vite.config.ts";
import { Config, Effect } from "effect";
import { defineConfig, mergeConfig } from "vite-plus";

const commit = Effect.runSync(
  Config.String("DEPLOYMENT_SHA").pipe(Config.withDefault("local"))
);

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    plugins: [
      {
        name: "recount-deployment-commit",
        transformIndexHtml: () => [
          {
            tag: "meta",
            attrs: { name: "recount-commit", content: commit },
            injectTo: "head",
          },
        ],
      },
    ],
  })
);
