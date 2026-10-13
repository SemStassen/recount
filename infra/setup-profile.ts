import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { ProfileStore, ProfileStoreLive } from "alchemy/Auth";
import { Console, Effect, Option } from "effect";
import { Command, Flag, Prompt } from "effect/cli";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";

const setupProfiles = Command.make(
  "setup-profile",
  {
    role: Flag.Literals("role", ["developer", "maintainer"]).pipe(
      Flag.optional,
      Flag.withDescription("Choose developer login or maintainer bootstrap")
    ),
  },
  Effect.fn(function* ({ role }) {
    const selectedRole = yield* Option.match(role, {
      onSome: Effect.succeed,
      onNone: () =>
        Prompt.Select({
          message: "What are you setting up?",
          choices: [
            {
              title: "Developer login (recommended for everyday work)",
              description:
                "Connect default; Cloudflare OAuth, GitHub CLI, Neon key",
              value: "developer",
            },
            {
              title:
                "Maintainer bootstrap (initial setup or CI credential changes)",
              description:
                "Connect admin and default; admin needs a Cloudflare bootstrap token",
              value: "maintainer",
            },
          ],
        }),
    });

    const profiles = yield* ProfileStore;
    const spawner = yield* ChildProcessSpawner;

    if (
      selectedRole === "maintainer" &&
      (yield* profiles.getProfile("admin")) === undefined
    ) {
      yield* profiles.createProfile("admin");
    }

    const selectedProfiles =
      selectedRole === "maintainer" ? ["admin", "default"] : ["default"];

    for (const profile of selectedProfiles) {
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

    yield* Console.log(
      selectedRole === "maintainer"
        ? "Profiles connected. Run vp run setup to provision CI and deploy production."
        : "Developer profile connected. Run vp run dev to start development."
    );

    return yield* Effect.void;
  }, Effect.provide(ProfileStoreLive))
).pipe(
  Command.withDescription(
    "Connect personal accounts using native Alchemy authentication"
  )
);

BunRuntime.runMain(
  Command.run(setupProfiles, { version: "0.0.0" }).pipe(
    Effect.provide(BunServices.layer)
  )
);
