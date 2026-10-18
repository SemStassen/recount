import { generateUUID } from "@recount/kernel";
import {
  Config,
  ConfigProvider,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Predicate,
  Result,
  Schedule,
} from "effect";
import { HttpClient } from "effect/http";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { RecordingEngineDiagnostics } from "../recording-engine-diagnostics.ts";
import type { RecordingEngineDiagnostic } from "../recording-engine-diagnostics.ts";
import {
  RecordingEngine,
  RecordingEngineSessionError,
  RecordingEngineFailure,
} from "../recording-engine.ts";
import type {
  CaptureAccessMode,
  RecordingEngineSession,
} from "../recording-engine.ts";
import { ScreenpipeClient } from "./client.ts";
import { findAvailablePort } from "./find-available-port.ts";
import { acquireScreenpipeHealthObservation } from "./health-observation.ts";

const screenpipeLoopbackAddress = "127.0.0.1";

/** Arguments which keep Screenpipe limited to local visual OCR. */
const screenpipeArguments = (
  port: number,
  dataDirectory: string
): ReadonlyArray<string> => [
  "record",
  "--port",
  String(port),
  "--data-dir",
  dataDirectory,
  "--disable-audio",
  "--disable-telemetry",
  "--disable-keyboard-capture",
  "--disable-clipboard-capture",
  // Scoped finalizers cannot run after recorder process death.
  "--auto-destruct-pid",
  String(process.pid),
];

interface ScreenpipeOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
  readonly searchPath?: string | undefined;
}

/** Acquires one ready sidecar. Closing the caller's scope terminates the child. */
export const acquireScreenpipeSession = (
  options: ScreenpipeOptions,
  requireAccess: (
    access: CaptureAccessMode
  ) => Effect.Effect<void, RecordingEngineFailure> = () => Effect.void
) =>
  Effect.gen(function* () {
    const diagnostics = yield* RecordingEngineDiagnostics;
    const sessionId = generateUUID();

    const record = (event: RecordingEngineDiagnostic) =>
      diagnostics.record({ ...event, sessionId });

    yield* record({ event: "starting" });

    return yield* Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { executablePath } = options;

      const executableExists = yield* fileSystem
        .exists(executablePath)
        .pipe(
          Effect.mapError(
            (cause) =>
              new RecordingEngineFailure({ reason: "configuration", cause })
          )
        );

      if (!executableExists) {
        return yield* new RecordingEngineFailure({
          reason: "missingExecutable",
          cause: `Screenpipe executable is missing at ${executablePath}. Run \`vp run @recount/desktop#build-screenpipe\`.`,
        });
      }

      const port = yield* findAvailablePort(screenpipeLoopbackAddress).pipe(
        Effect.mapError(
          (cause) =>
            new RecordingEngineFailure({ reason: "unavailable", cause })
        )
      );

      const apiKey = generateUUID();

      const searchPath = Option.getOrUndefined(
        yield* Config.option(Config.String("PATH")).pipe(
          Effect.mapError(
            (cause) =>
              new RecordingEngineFailure({ reason: "configuration", cause })
          )
        )
      );

      const systemRoot = Option.getOrUndefined(
        yield* Config.option(Config.String("SystemRoot")).pipe(
          Effect.mapError(
            (cause) =>
              new RecordingEngineFailure({ reason: "configuration", cause })
          )
        )
      );

      // The endpoint, token, and client belong to the persistent recording engine session.
      const clientContext = yield* Layer.build(
        ScreenpipeClient.layer({
          baseUrl: new URL(`http://${screenpipeLoopbackAddress}:${port}/`),
          apiKey,
        })
      );

      const client = Context.get(clientContext, ScreenpipeClient);

      // Registered before the child so it records completion after child cleanup.
      yield* Effect.addFinalizer(() => record({ event: "stopped" }));

      const child = yield* ChildProcess.make(
        executablePath,
        screenpipeArguments(port, options.dataDirectory),
        {
          env: {
            SCREENPIPE_API_KEY: apiKey,
            SCREENPIPE_EXECUTABLE: executablePath,
            SCREENPIPE_DATA_DIR: options.dataDirectory,
            PATH: options.searchPath ?? searchPath,
            SystemRoot: systemRoot,
          },
          stderr: "ignore",
          stdout: "ignore",
          windowsHide: true,
          // Session closure must finish even if Screenpipe ignores SIGTERM.
          forceKillAfter: "3 seconds",
        }
      ).pipe(
        Effect.mapError(
          (cause) =>
            new RecordingEngineFailure({ reason: "spawnFailed", cause })
        )
      );

      yield* record({ event: "spawned", pid: child.pid });

      const exited = child.exitCode.pipe(
        Effect.mapError(
          () =>
            new RecordingEngineFailure({
              reason: "unavailable",
              cause: "Could not observe recording engine process",
            })
        ),
        Effect.flatMap((exitCode) =>
          Effect.fail(
            new RecordingEngineFailure({
              reason: "processExited",
              exitCode,
              cause: "Recording engine exited unexpectedly",
            })
          )
        )
      );

      // Wait for readiness, failing if the child exits or startup takes too long.
      yield* client.checkHistoryReady.pipe(
        Effect.retry(Schedule.spaced("250 millis")),
        Effect.raceFirst(exited),
        Effect.timeout("30 seconds"),
        Effect.mapError((cause) =>
          cause instanceof RecordingEngineFailure
            ? cause
            : new RecordingEngineFailure({
                reason: Predicate.isTagged(cause, "TimeoutError")
                  ? "readinessTimeout"
                  : "processExited",
                cause,
              })
        )
      );
      yield* record({ event: "ready", pid: child.pid });

      const health = yield* acquireScreenpipeHealthObservation(
        client.getHealth,
        record
      );

      return {
        acquireCapture: (access) =>
          Effect.gen(function* () {
            yield* requireAccess(access);
            yield* record({
              event: "starting",
              capture: "starting",
              pid: child.pid,
            });
            yield* Effect.addFinalizer(() =>
              Effect.gen(function* () {
                if (yield* child.isRunning.pipe(Effect.orDie)) {
                  const stopped = yield* client
                    .setCaptureEnabled(false)
                    .pipe(Effect.result);

                  if (Result.isFailure(stopped)) {
                    // A failed stop cannot leave capture active behind a disabled setting.
                    yield* child
                      .kill({ killSignal: "SIGKILL" })
                      .pipe(Effect.orDie);
                    // The process adapter reports signal termination as a typed
                    // failure; either result still joins the child's exit.
                    yield* child.exitCode.pipe(Effect.result);
                  }
                }

                yield* record({
                  event: "stopped",
                  capture: "stopped",
                  pid: child.pid,
                });
              })
            );
            yield* client
              .setCaptureEnabled(true, access === "request")
              .pipe(
                Effect.mapError(
                  (cause) =>
                    new RecordingEngineFailure({ reason: "unavailable", cause })
                )
              );
            yield* client.checkCaptureReady.pipe(
              Effect.retry(Schedule.spaced("250 millis")),
              Effect.timeout("30 seconds"),
              Effect.raceFirst(exited),
              Effect.mapError((cause) =>
                cause instanceof RecordingEngineFailure
                  ? cause
                  : new RecordingEngineFailure({
                      reason: "readinessTimeout",
                      cause,
                    })
              )
            );
            yield* record({ event: "ready", capture: "ready", pid: child.pid });

            const captureHealth = yield* health.observeCapture;

            return {
              waitForFailure: captureHealth.waitForFailure.pipe(
                Effect.raceFirst(exited),
                Effect.tapError((error) =>
                  record({
                    event: "failed",
                    capture: "failed",
                    reason: error.reason,
                    exitCode: error.exitCode,
                    pid: child.pid,
                  })
                )
              ),
            };
          }).pipe(
            Effect.tapError((error) =>
              record({
                event: "failed",
                capture: "failed",
                reason: error.reason,
                exitCode: error.exitCode,
                pid: child.pid,
              })
            )
          ),
        getRecordedActivityEvidence: (query) =>
          client
            .getRecordedActivityEvidence(query)
            .pipe(
              Effect.catchTag("desktop/ScreenpipeError", (cause) =>
                Effect.fail(new RecordingEngineSessionError({ cause }))
              )
            ),
        getRecordedActivitySummary: (query) =>
          client
            .getRecordedActivitySummary(query)
            .pipe(
              Effect.mapError(
                (cause) => new RecordingEngineSessionError({ cause })
              )
            ),
        waitForFailure: health.waitForFailure.pipe(
          Effect.raceFirst(exited),
          Effect.tapError((error) =>
            record({
              event: "failed",
              reason: error.reason,
              exitCode: error.exitCode,
              pid: child.pid,
            })
          )
        ),
      } satisfies RecordingEngineSession;
    }).pipe(
      Effect.tapError((error) =>
        record({
          event: "failed",
          reason: error.reason,
          exitCode: error.exitCode,
        })
      )
    );
  });

/** Capture native dependencies once; each open still owns its token, client and child scope. */
export const recordingEngineScreenpipeLayer = (
  options: ScreenpipeOptions,
  requireAccess: (
    access: CaptureAccessMode
  ) => Effect.Effect<void, RecordingEngineFailure>
) =>
  Layer.effect(
    RecordingEngine,
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const httpClient = yield* HttpClient.HttpClient;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const config = yield* ConfigProvider.ConfigProvider;
      const path = yield* Path.Path;
      const diagnostics = yield* RecordingEngineDiagnostics;

      return RecordingEngine.of({
        open: acquireScreenpipeSession(options, requireAccess).pipe(
          Effect.provideService(FileSystem.FileSystem, fileSystem),
          Effect.provideService(HttpClient.HttpClient, httpClient),
          Effect.provideService(
            ChildProcessSpawner.ChildProcessSpawner,
            spawner
          ),
          Effect.provideService(ConfigProvider.ConfigProvider, config),
          Effect.provideService(Path.Path, path),
          Effect.provideService(RecordingEngineDiagnostics, diagnostics)
        ),
      });
    })
  );
