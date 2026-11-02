import { generateUuid } from "@recount/kernel";
import { ConfigProvider, Context, Effect, FileSystem, Layer } from "effect";
import { HttpClient } from "effect/http";
import { ChildProcessSpawner } from "effect/process";

import {
  RecordingEngineDiagnostics,
  failureDiagnostic,
} from "../recording-engine-diagnostics.ts";
import type { RecordingEngineDiagnostic } from "../recording-engine-diagnostics.ts";
import {
  RecordingEngine,
  RecordingEngineSessionError,
} from "../recording-engine.ts";
import type {
  CaptureAccessMode,
  RecordingEngineFailure,
  RecordingEngineSession,
} from "../recording-engine.ts";
import { acquireScreenpipeCapture } from "./capture-session.ts";
import { ScreenpipeClient } from "./client.ts";
import { acquireScreenpipeHealthObservation } from "./health-observation.ts";
import { awaitScreenpipeReadiness, launchScreenpipe } from "./process.ts";

export interface ScreenpipeSessionOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
  readonly searchPath?: string | undefined;
}

type RequireCaptureAccess = (
  access: CaptureAccessMode
) => Effect.Effect<void, RecordingEngineFailure>;

/** Acquires one ready engine serving history. Closing the caller's scope terminates the child. */
const acquireScreenpipeSession = Effect.fn("acquireScreenpipeSession")(
  function* (
    options: ScreenpipeSessionOptions,
    requireAccess: RequireCaptureAccess
  ) {
    const recordingEngineDiagnostics = yield* RecordingEngineDiagnostics;
    const sessionId = generateUuid();

    const record = (event: RecordingEngineDiagnostic) =>
      recordingEngineDiagnostics.record({ ...event, sessionId });

    yield* record({ event: "starting" });

    return yield* Effect.gen(function* () {
      // Registered before the child so it records completion after child cleanup.
      yield* Effect.addFinalizer(() => record({ event: "stopped" }));

      const engine = yield* launchScreenpipe({
        ...options,
        ownerPid: process.pid,
      });

      // Every event after spawning identifies the child it describes.
      const recordEngine = (event: RecordingEngineDiagnostic) =>
        record({ ...event, pid: engine.pid });

      yield* recordEngine({ event: "spawned" });

      // Each launch has its own port and token, so its client lives in this scope.
      const clientContext = yield* Layer.build(
        ScreenpipeClient.layer({
          baseUrl: engine.baseUrl,
          apiKey: engine.apiKey,
        })
      );

      const client = yield* ScreenpipeClient.pipe(
        Effect.provide(clientContext)
      );

      yield* awaitScreenpipeReadiness(engine, client.checkHistoryReady);
      yield* recordEngine({ event: "ready" });

      const health = yield* acquireScreenpipeHealthObservation(
        recordEngine
      ).pipe(Effect.provide(clientContext));

      return {
        acquireCapture: (access) =>
          acquireScreenpipeCapture(
            { engine, health, record: recordEngine, requireAccess },
            access
          ).pipe(Effect.provide(clientContext)),
        getRecordedActivitySummary: (query) =>
          client
            .getRecordedActivitySummary(query)
            .pipe(
              Effect.mapError((cause) =>
                RecordingEngineSessionError.make({ cause })
              )
            ),
        getRecordedActivityEvidence: (query) =>
          client
            .getRecordedActivityEvidence(query)
            .pipe(
              Effect.catchTag("desktop/ScreenpipeError", (cause) =>
                Effect.fail(RecordingEngineSessionError.make({ cause }))
              )
            ),
        waitForFailure: health.waitForFailure.pipe(
          Effect.raceFirst(engine.exited),
          Effect.tapError((failure) =>
            recordEngine({ event: "failed", ...failureDiagnostic(failure) })
          )
        ),
      } satisfies RecordingEngineSession;
    }).pipe(
      Effect.tapError((failure) =>
        record({ event: "failed", ...failureDiagnostic(failure) })
      )
    );
  }
);

/** Captures native dependencies once; each open still owns its token, client and child scope. */
export const recordingEngineScreenpipeLayer = (
  options: ScreenpipeSessionOptions,
  requireAccess: RequireCaptureAccess
) =>
  Layer.effect(
    RecordingEngine,
    Effect.gen(function* () {
      // Pick only native services: the full context would also carry this
      // layer's Scope and bind every child to the layer instead of the caller.
      const nativeServices = (yield* Effect.context<
        | FileSystem.FileSystem
        | HttpClient.HttpClient
        | ChildProcessSpawner.ChildProcessSpawner
        | RecordingEngineDiagnostics
      >()).pipe(
        Context.pick(
          FileSystem.FileSystem,
          HttpClient.HttpClient,
          ChildProcessSpawner.ChildProcessSpawner,
          ConfigProvider.ConfigProvider,
          RecordingEngineDiagnostics
        )
      );

      return RecordingEngine.of({
        open: acquireScreenpipeSession(options, requireAccess).pipe(
          Effect.provideContext(nativeServices)
        ),
      });
    })
  );
