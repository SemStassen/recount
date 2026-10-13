import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { AuthProviders, ProfileStore, withProfileOverride } from "alchemy/Auth";
import * as Cloudflare from "alchemy/Cloudflare";
import { ConfigProvider, Console, Effect, Layer } from "effect";
import { Command } from "effect/cli";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

import { deploymentAccount } from "./deployment-account.ts";

const setupProfile = Command.make(
  "setup-profile",
  {},
  Effect.fn(function* () {
    const profiles = yield* ProfileStore;
    const connected = yield* profiles.ensureProfile("default");

    const missing = ["Cloudflare", "Neon"].filter(
      (provider) => connected.providers[provider] === undefined
    );

    if (missing.length > 0) {
      yield* Console.log(
        "Connect semstassen@gmail.com accounts for remote deployment. Prefer Cloudflare OAuth and a Neon API key. Local development needs no cloud login."
      );
      const spawner = yield* ChildProcessSpawner;

      const code = yield* spawner.exitCode(
        ChildProcess.make(
          process.execPath,
          [
            "--no-env-file",
            "x",
            "--bun",
            "--no-install",
            "alchemy",
            "profile",
            "edit",
            "--config",
            "alchemy.run.ts",
            "--profile",
            "default",
            ...missing.flatMap((provider) => ["--add", provider]),
          ],
          { stdin: "inherit", stdout: "inherit", stderr: "inherit" }
        )
      );

      if (code !== 0) {
        return yield* Effect.die(new Error(`Profile setup stopped (${code}).`));
      }
    }

    const { accountId, orgId } = yield* deploymentAccount;

    return yield* Console.log(
      `Deployment profile connected.\nCloudflare: ${accountId}\nNeon organization: ${orgId}\nOn first setup, run vp run setup, then vp run deploy.`
    );
  })
).pipe(
  Command.withDescription("Connect Cloudflare and Neon for remote deployment")
);

BunRuntime.runMain(
  Command.run(setupProfile, { version: "0.0.0" }).pipe(
    Effect.provide(
      Cloudflare.CloudflareApiLive().pipe(Layer.provideMerge(BunServices.layer))
    ),
    Effect.provideService(AuthProviders, {}),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      withProfileOverride(ConfigProvider.fromEnv(), "default")
    )
  )
);
