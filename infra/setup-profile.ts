import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { ProfileStore, ProfileStoreLive } from "alchemy/Auth";
import { Console, Effect, Layer } from "effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

const setupProfiles = Effect.gen(function* () {
  const profiles = yield* ProfileStore;
  const spawner = yield* ChildProcessSpawner;

  if ((yield* profiles.getProfile("admin")) === undefined) {
    yield* profiles.createProfile("admin");
  }

  for (const profile of ["admin", "default"]) {
    const connected = yield* profiles.ensureProfile(profile);

    const missing = ["Cloudflare", "GitHub", "Neon"].filter(
      (provider) => connected.providers[provider] === undefined
    );

    if (missing.length === 0) {
      yield* Console.log(
        `Profile ${profile} already has its provider connections.`
      );
      continue;
    }

    yield* Console.log(
      profile === "admin"
        ? "Connect bootstrap credentials in admin; Cloudflare needs a token that can mint CI tokens."
        : "Connect the same accounts in default for everyday deployment; prefer Cloudflare OAuth or a scoped token."
    );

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
          "alchemy.ci.ts",
          "--profile",
          profile,
          ...missing.flatMap((provider) => ["--add", provider]),
        ],
        { stdin: "inherit", stdout: "inherit", stderr: "inherit" }
      )
    );

    if (code !== 0) {
      return yield* Effect.die(
        new Error(`Profile setup stopped: ${profile} exited ${code}.`)
      );
    }
  }

  return yield* Effect.void;
});

BunRuntime.runMain(
  setupProfiles.pipe(
    Effect.provide(ProfileStoreLive.pipe(Layer.provideMerge(BunServices.layer)))
  )
);
