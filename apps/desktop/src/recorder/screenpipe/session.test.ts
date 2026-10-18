import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, expect, it } from "@effect/vitest";
import {
  Config,
  Deferred,
  Effect,
  Fiber,
  FileSystem,
  Layer,
  Path,
  Queue,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { TestClock } from "effect/testing";

import { recordedActivityQuery } from "../../../tests/fixtures/recorded-activity-query.ts";
import { RecordingEngineDiagnostics } from "../recording-engine-diagnostics.ts";
import type { RecordingEngineDiagnostic } from "../recording-engine-diagnostics.ts";
import type { CaptureAccessMode } from "../recording-engine.ts";
import { acquireScreenpipeSession } from "./session.ts";

const makeSessionHarness = (
  mode:
    | "healthy"
    | "stubborn"
    | "unhealthy"
    | "exit"
    | "stale"
    | "stop-rejected"
) =>
  Effect.gen(function* () {
    const nativeSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    const dataDirectory = path.join(directory, "screenpipe");
    const events: Array<RecordingEngineDiagnostic> = [];
    const accessModes: Array<CaptureAccessMode> = [];
    const warnings = yield* Queue.unbounded<RecordingEngineDiagnostic>();

    const fixturePath = yield* path.fromFileUrl(
      new URL(
        "../../../tests/recorder/fixtures/fake-screenpipe.ts",
        import.meta.url
      )
    );

    let handle: ChildProcessSpawner.ChildProcessHandle | undefined;

    const childSpawned =
      yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>();

    const spawner = ChildProcessSpawner.make((command) =>
      Effect.gen(function* () {
        expect(command._tag).toBe("StandardCommand");

        if (!ChildProcess.isStandardCommand(command)) {
          return yield* Effect.die(
            new Error("Expected a single Screenpipe command.")
          );
        }

        expect(command.command).toBe(process.execPath);
        expect(command.options.env?.PATH).toBe(
          yield* Config.String("PATH").pipe(Effect.orDie)
        );
        expect(command.options.env?.SCREENPIPE_DATA_DIR).toBe(dataDirectory);
        const port = command.args.at(2);
        expect(port).toBeDefined();
        expect(Number(port)).toBeGreaterThan(0);
        expect(command.args).toStrictEqual([
          "record",
          "--port",
          port,
          "--data-dir",
          dataDirectory,
          "--disable-audio",
          "--disable-telemetry",
          "--disable-keyboard-capture",
          "--disable-clipboard-capture",
          "--auto-destruct-pid",
          String(process.pid),
        ]);
        handle = yield* nativeSpawner.spawn(
          ChildProcess.make("bun", [fixturePath, ...command.args], {
            ...command.options,
            env: {
              ...command.options.env,
              FAKE_SCREENPIPE_MODE: mode,
            },
            extendEnv: true,
          })
        );

        yield* Deferred.succeed(childSpawned, handle);

        return handle;
      })
    );

    const acquire = acquireScreenpipeSession(
      {
        executablePath: process.execPath,
        dataDirectory,
      },
      (access) =>
        Effect.sync(() => {
          accessModes.push(access);
        })
    ).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.provideService(RecordingEngineDiagnostics, {
        record: (event) =>
          Effect.sync(() => {
            events.push(event);
          }).pipe(
            Effect.andThen(
              event.event === "healthWarning"
                ? Queue.offer(warnings, event).pipe(Effect.asVoid)
                : Effect.void
            )
          ),
      })
    );

    return {
      acquire,
      events,
      accessModes,
      nextHealthWarning: Queue.take(warnings),
      waitForChild: Deferred.await(childSpawned),
      child: () => {
        assert.ok(handle);

        return handle;
      },
    };
  });

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

describe("Screenpipe session", () => {
  it.live("acquires an authenticated session and releases the child", () =>
    Effect.gen(function* () {
      const session = yield* makeSessionHarness("healthy");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const screenpipe = yield* session.acquire;

          const summary = yield* screenpipe.getRecordedActivitySummary(
            recordedActivityQuery
          );

          expect(summary.apps).toStrictEqual([]);
          expect(yield* session.child().isRunning).toBe(true);
        })
      );
      expect(yield* session.child().isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );

  // Windows forcibly terminates on SIGTERM, so it cannot exercise this POSIX failure.
  it.skipIf(process.platform === "win32")(
    "forces a child that ignores graceful termination to exit",
    async () => {
      let hasWatchdogFired = false;
      let watchdog: ReturnType<typeof setTimeout> | undefined;

      try {
        await Effect.runPromise(
          Effect.gen(function* () {
            const session = yield* makeSessionHarness("stubborn");
            yield* Effect.scoped(
              Effect.gen(function* () {
                yield* session.acquire;
                // A failing regression must release its child instead of hanging the suite.
                watchdog = setTimeout(() => {
                  hasWatchdogFired = true;
                  process.kill(session.child().pid, "SIGKILL");
                }, 5000);
              })
            );
            expect(
              hasWatchdogFired,
              "Session cleanup exceeded its grace period."
            ).toBe(false);
            expect(yield* session.child().isRunning).toBe(false);
          }).pipe(Effect.scoped, Effect.provide(dependencies))
        );
      } finally {
        clearTimeout(watchdog);
      }
    },
    10_000
  );

  it.effect("releases the child when readiness fails", () =>
    Effect.gen(function* () {
      const session = yield* makeSessionHarness("unhealthy");

      const acquisitionFiber = yield* Effect.scoped(session.acquire).pipe(
        Effect.forkChild
      );

      // Spawn a real child before fast-forwarding the readiness timeout.
      const child = yield* session.waitForChild;
      yield* TestClock.adjust("30 seconds");

      const timeoutError = yield* Fiber.join(acquisitionFiber).pipe(
        Effect.flip
      );

      expect(timeoutError).toMatchObject({ reason: "readinessTimeout" });
      expect(yield* child.isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );

  it.live(
    "keeps the same history service across capture enable and disable without background consent",
    () =>
      Effect.gen(function* () {
        const session = yield* makeSessionHarness("healthy");
        yield* Effect.scoped(
          Effect.gen(function* () {
            const recordingEngine = yield* session.acquire;
            const { pid } = session.child();

            const before = yield* recordingEngine.getRecordedActivitySummary(
              recordedActivityQuery
            );

            expect(session.accessModes).toStrictEqual([]);
            yield* Effect.scoped(recordingEngine.acquireCapture("request"));
            expect(session.accessModes).toStrictEqual(["request"]);
            expect(session.child().pid).toBe(pid);
            expect(yield* session.child().isRunning).toBe(true);
            expect(
              yield* recordingEngine.getRecordedActivitySummary(
                recordedActivityQuery
              )
            ).toStrictEqual(before);
            expect(session.events).toStrictEqual(
              expect.arrayContaining([
                expect.objectContaining({ capture: "stopped" }),
              ])
            );
          })
        );
        expect(yield* session.child().isRunning).toBe(false);
      }).pipe(Effect.provide(dependencies))
  );

  it.live(
    "kills the recording engine if capture stop is not acknowledged",
    () =>
      Effect.gen(function* () {
        const session = yield* makeSessionHarness("stop-rejected");
        yield* Effect.scoped(
          Effect.gen(function* () {
            const recordingEngine = yield* session.acquire;
            yield* Effect.scoped(recordingEngine.acquireCapture("request"));
            expect(yield* session.child().isRunning).toBe(false);
          })
        );
      }).pipe(Effect.provide(dependencies))
  );

  it.live("fails acquisition when the child exits during startup", () =>
    Effect.gen(function* () {
      const session = yield* makeSessionHarness("exit");
      const error = yield* Effect.scoped(session.acquire).pipe(Effect.flip);
      expect(error).toMatchObject({ reason: "processExited", exitCode: 1 });
      expect(session.events).toStrictEqual(
        expect.arrayContaining([
          expect.objectContaining({
            event: "failed",
            reason: "processExited",
            exitCode: 1,
          }),
        ])
      );
      expect(yield* session.child().isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );

  it.effect(
    "reports sustained unhealthy capture and retains the failure reason through shutdown",
    () =>
      Effect.gen(function* () {
        const session = yield* makeSessionHarness("stale");
        yield* Effect.scoped(
          Effect.gen(function* () {
            const recordingEngine = yield* session.acquire.pipe(
              TestClock.withLive
            );

            const recordingEngineObservation =
              yield* recordingEngine.waitForFailure.pipe(Effect.forkChild);

            const capture = yield* recordingEngine
              .acquireCapture("check")
              .pipe(TestClock.withLive);

            expect(yield* session.child().isRunning).toBe(true);

            const observation = yield* capture.waitForFailure.pipe(
              Effect.forkChild
            );

            yield* TestClock.adjust("10 seconds");
            expect((yield* session.nextHealthWarning).consecutiveFailures).toBe(
              1
            );
            yield* TestClock.adjust("10 seconds");
            expect((yield* session.nextHealthWarning).consecutiveFailures).toBe(
              2
            );
            yield* TestClock.adjust("10 seconds");
            expect(
              yield* Fiber.join(observation).pipe(Effect.flip)
            ).toMatchObject({ reason: "captureUnhealthy" });
            expect(recordingEngineObservation.pollUnsafe()).toBeUndefined();
          })
        );
        expect(yield* session.child().isRunning).toBe(false);
        expect(session.events).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              event: "failed",
              reason: "captureUnhealthy",
            }),
            expect.objectContaining({ event: "stopped" }),
          ])
        );
      }).pipe(Effect.provide(dependencies))
  );
});
