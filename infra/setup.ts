import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Console, Effect, FileSystem, Schema } from "effect";
import { Base64 } from "effect/encoding";

class SetupError extends Schema.TaggedError<SetupError>()("SetupError", {
  message: Schema.String,
}) {}

const randomKey = () =>
  Base64.encode(crypto.getRandomValues(new Uint8Array(32)));

export const createProductionSecrets = Effect.fn("createProductionSecrets")(
  function* (path: string) {
    const fs = yield* FileSystem.FileSystem;

    yield* fs
      .writeFileString(
        path,
        `BETTER_AUTH_SECRET=${randomKey()}\nENCRYPTION_KEY=${randomKey()}\n`,
        { flag: "wx", mode: 0o600 }
      )
      .pipe(
        Effect.mapError(
          () =>
            new SetupError({
              message: `Could not create ${path}. Existing files are never overwritten. For an existing installation, restore its keys from your password manager instead of generating replacements.`,
            })
        )
      );

    yield* Console.log(
      `Created ${path} with private permissions. Save both keys in your password manager before the first deployment.`
    );
  }
);

if (import.meta.main) {
  BunRuntime.runMain(
    createProductionSecrets(
      `${import.meta.dirname}/../.env.production.local`
    ).pipe(Effect.provide(BunServices.layer))
  );
}
