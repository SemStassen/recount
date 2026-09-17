import type { ScreenObservationAuthorization } from "@recount/interface/platform";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";

const SessionReply = Schema.NullOr(
  Schema.Struct({
    user: Schema.Struct({ id: Schema.String }),
    session: Schema.Struct({ expiresAt: Schema.String }),
  })
);

/** Encrypted credential storage and backend verification. The coordinator owns authority. */
export class TrackerCredentials extends Context.Service<
  TrackerCredentials,
  {
    readonly load: Effect.Effect<string | null>;
    readonly save: (credential: string | null) => Effect.Effect<void, unknown>;
    readonly verify: (
      credential: string
    ) => Effect.Effect<ScreenObservationAuthorization, unknown>;
  }
>()("@recount/desktop/TrackerCredentials") {
  static readonly layer = (credentialPath: string, serverUrl: string) =>
    Layer.effect(
      TrackerCredentials,
      Effect.gen(function* () {
        const { safeStorage } = yield* Effect.promise(
          async () => await import("electron")
        );

        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        return TrackerCredentials.of({
          load: Effect.gen(function* () {
            if (!(yield* fs.exists(credentialPath))) {
              return null;
            }

            const encrypted = yield* fs.readFile(credentialPath);

            return safeStorage.decryptString(Buffer.from(encrypted));
          }).pipe(
            Effect.catchCause(() =>
              Effect.logWarning(
                "[tracker] stored credentials could not be opened; sign in again."
              ).pipe(Effect.as(null))
            )
          ),
          save: (credential) =>
            Effect.gen(function* () {
              if (credential === null) {
                yield* fs.remove(credentialPath, { force: true });

                return;
              }

              if (
                !safeStorage.isEncryptionAvailable() ||
                (process.platform === "linux" &&
                  safeStorage.getSelectedStorageBackend() === "basic_text")
              ) {
                yield* Effect.fail(
                  new Error("Secure credential storage is unavailable")
                );

                return;
              }

              yield* fs.makeDirectory(path.dirname(credentialPath), {
                recursive: true,
                mode: 0o700,
              });

              const encrypted = safeStorage.encryptString(credential);
              yield* fs.writeFile(`${credentialPath}.tmp`, encrypted, {
                mode: 0o600,
              });
              yield* fs
                .rename(`${credentialPath}.tmp`, credentialPath)
                .pipe(
                  Effect.ensuring(
                    fs
                      .remove(`${credentialPath}.tmp`, { force: true })
                      .pipe(Effect.ignore)
                  )
                );
            }),
          verify: (credential) =>
            Effect.gen(function* () {
              const response = yield* Effect.tryPromise(
                async (signal) =>
                  await fetch(new URL("/api/auth/get-session", serverUrl), {
                    headers: { Cookie: credential },
                    signal,
                    redirect: "error",
                  })
              );

              if (response.status === 401 || response.status === 403) {
                return { state: "signedOut" as const };
              }

              if (!response.ok) {
                return yield* Effect.fail(
                  new Error("Session validation unavailable")
                );
              }

              const raw = yield* Effect.tryPromise(
                async () => await response.text()
              );

              const session = yield* Schema.decodeUnknownEffect(
                Schema.fromJsonString(SessionReply)
              )(raw);

              return session === null
                ? { state: "signedOut" as const }
                : {
                    state: "authorized" as const,
                    userId: session.user.id,
                    expiresAt: session.session.expiresAt,
                  };
            }).pipe(Effect.timeout("5 seconds")),
        });
      })
    );
}
