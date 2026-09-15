import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, Path } from "effect";
import { vi } from "vite-plus/test";

import { TrackerAuthorization } from "../../src/tracker/authorization.ts";
import { TrackerCapture } from "../../src/tracker/capture.ts";
import { ScreenpipeSession } from "../../src/tracker/screenpipe/session.ts";
import type { TrackerStoredState } from "../../src/tracker/state-store.ts";
import { TrackerStateStore } from "../../src/tracker/state-store.ts";

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  return {
    ...electron,
    safeStorage: {
      ...electron.safeStorage,
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "gnome_libsecret",
      encryptString: (value: string) => Buffer.from(value),
      decryptString: (value: Buffer) => value.toString(),
    },
  };
});

describe("tracker-owned authorization", () => {
  it.live(
    "restores capture preference but waits for credential verification on restart",
    () =>
      Effect.gen(function* () {
        let starts = 0;
        let offline = true;
        const fetchMock = vi.fn<typeof fetch>(async () => {
          await Promise.resolve();
          if (offline) {
            throw new Error("offline");
          }
          return Response.json({
            user: { id: "verified-user" },
            session: { expiresAt: "2099-01-01T00:00:00Z" },
          });
        });
        vi.stubGlobal("fetch", fetchMock);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            vi.unstubAllGlobals();
          })
        );
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(
          path.join(directory, "tracker-state.json"),
          JSON.stringify({
            capturePreference: "enabled",
            authorization: {
              state: "authorized",
              userId: "previous-user",
              expiresAt: "2099-01-01T00:00:00Z",
            },
          })
        );
        const credentialPath = path.join(directory, "session.enc");
        // The mocked safeStorage above uses an identity encoding.
        yield* fs.writeFileString(
          credentialPath,
          "recount.session_token=credential"
        );
        const capture = yield* TrackerCapture.layer({
          makeSession: () =>
            Layer.effect(
              ScreenpipeSession,
              Effect.sync(() => {
                starts += 1;
                return {
                  getActivitySummary: () => Effect.succeed({ apps: [] }),
                  waitForExit: Effect.never,
                };
              })
            ),
        }).pipe(
          Layer.provide(TrackerStateStore.layer(directory)),
          Layer.provide(
            TrackerAuthorization.layer(credentialPath, "https://recount.test")
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCapture))
        );
        assert.strictEqual(starts, 0);
        assert.deepStrictEqual(yield* capture.getStatus, {
          capturePreference: "enabled",
          authorization: "signedOut",
          collector: "stopped",
          historyAvailability: "unauthorized",
        });
        assert.strictEqual(starts, 0);
        offline = false;
        yield* capture.handlePowerEvent("resume");
        assert.strictEqual(starts, 1);
        assert.strictEqual((yield* capture.getStatus).collector, "running");
        assert.strictEqual(
          fetchMock.mock.calls[1]?.[1]?.headers &&
            new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get("Cookie"),
          "recount.session_token=credential"
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );

  it.live(
    "uses the server identity and stops capture on confirmed invalidation",
    () =>
      Effect.gen(function* () {
        let starts = 0;
        let stops = 0;
        let mode: "valid" | "offline" | "invalid" = "valid";
        const fetchMock = vi.fn<typeof fetch>(async () => {
          await Promise.resolve();
          if (mode === "offline") {
            throw new Error("offline");
          }
          if (mode === "invalid") {
            return new Response(null, { status: 401 });
          }
          return Response.json({
            user: { id: "verified-user" },
            session: { expiresAt: "2099-01-01T00:00:00Z" },
          });
        });
        vi.stubGlobal("fetch", fetchMock);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            vi.unstubAllGlobals();
          })
        );
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fs.makeTempDirectoryScoped();
        const capture = yield* TrackerCapture.layer({
          makeSession: () =>
            Layer.effect(
              ScreenpipeSession,
              Effect.gen(function* () {
                starts += 1;
                yield* Effect.addFinalizer(() =>
                  Effect.sync(() => {
                    stops += 1;
                  })
                );
                return {
                  getActivitySummary: () => Effect.succeed({ apps: [] }),
                  waitForExit: Effect.never,
                };
              })
            ),
        })
          .pipe(
            Layer.provide(
              Layer.succeed(TrackerStateStore, {
                load: Effect.succeed<TrackerStoredState>({
                  capturePreference: "enabled",
                  authorization: { state: "signedOut" },
                }),
                save: () => Effect.void,
              })
            )
          )
          .pipe(
            Layer.provide(
              TrackerAuthorization.layer(
                path.join(directory, "session.enc"),
                "https://recount.test"
              )
            ),
            Layer.build,
            Effect.map((context) => Context.get(context, TrackerCapture))
          );
        assert.strictEqual(starts, 0);
        yield* capture.updateAuthorization(
          {
            state: "authorized",
            userId: "untrusted",
            expiresAt: "2099-01-01T00:00:00Z",
          },
          "recount.session_token=credential"
        );
        assert.strictEqual(starts, 1);
        mode = "offline";
        yield* capture.handlePowerEvent("resume");
        assert.strictEqual(stops, 0);
        mode = "invalid";
        yield* capture.handlePowerEvent("resume");
        assert.strictEqual(stops, 1);
        const status = yield* capture.getStatus;
        assert.strictEqual(status.authorization, "signedOut");
        assert.isFalse(yield* fs.exists(path.join(directory, "session.enc")));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
