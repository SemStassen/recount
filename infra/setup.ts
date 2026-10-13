import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Console, Effect } from "effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

// Only sequencing: authentication, lookups, resources, and secrets are all
// handled by native Alchemy profiles/providers and the existing stacks.
const setup = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner;

  const stages = [
    { config: "alchemy.secrets.ts", stage: "production", profile: "default" },
    { config: "alchemy.secrets.ts", stage: "preview", profile: "default" },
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
        ],
        {
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit",
        }
      )
    );

    if (code !== 0) {
      return yield* Effect.die(
        new Error(`Setup stopped: ${config} ${stage} exited ${code}.`)
      );
    }
  }

  return yield* Console.log(
    "Application secrets prepared. Run vp run deploy to release production."
  );
});

BunRuntime.runMain(setup.pipe(Effect.provide(BunServices.layer)));
