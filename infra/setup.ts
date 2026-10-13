import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect } from "effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

import { projectSettings } from "./project-settings.ts";

// Only sequencing: authentication, lookups, resources, and secrets are all
// handled by native Alchemy profiles/providers and the existing stacks.
const setup = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner;

  const commit = yield* spawner.string(
    ChildProcess.make("git", ["rev-parse", "HEAD"])
  );

  const stages = [
    { config: "alchemy.ci.ts", stage: "bootstrap", profile: "admin" },
    { config: "alchemy.secrets.ts", stage: "production", profile: "default" },
    { config: "alchemy.secrets.ts", stage: "preview", profile: "default" },
    { config: "alchemy.run.ts", stage: "production", profile: "default" },
  ];

  for (const { config, stage, profile } of stages) {
    const code = yield* spawner.exitCode(
      ChildProcess.make(
        process.execPath,
        [
          "--no-env-file",
          "x",
          "--bun",
          "--no-install",
          "alchemy",
          "deploy",
          "--config",
          config,
          "--stage",
          stage,
          "--profile",
          profile,
          "--yes",
        ],
        {
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit",
          extendEnv: true,
          env: {
            DEPLOYMENT_SHA: commit.trim(),
            NEON_ORG_ID: projectSettings.neonOrgId,
            VITE_POSTHOG_KEY: projectSettings.posthog.key,
            VITE_POSTHOG_HOST: projectSettings.posthog.host,
          },
        }
      )
    );

    if (code !== 0) {
      return yield* Effect.die(
        new Error(`Setup stopped: ${config} ${stage} exited ${code}.`)
      );
    }
  }

  return yield* Effect.void;
});

BunRuntime.runMain(setup.pipe(Effect.provide(BunServices.layer)));
