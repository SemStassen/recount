import {
  Clock,
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
  Semaphore,
} from "effect";

import type { RecordingEngineFailure } from "./recording-engine.ts";

export interface RecordingEngineDiagnostic {
  readonly event:
    | "starting"
    | "spawned"
    | "ready"
    | "healthWarning"
    | "healthRecovered"
    | "failed"
    | "stopped";
  readonly subject?: "recordingEngine" | "capture";
  readonly capture?: "starting" | "ready" | "failed" | "stopped";
  readonly reason?: RecordingEngineFailure["reason"] | "databaseWriteIdle";
  readonly pid?: number;
  readonly exitCode?: number | undefined;
  readonly consecutiveFailures?: number;
}

/** The diagnostic fields of a failure; its cause stays out of the log. */
export const failureDiagnostic = (failure: RecordingEngineFailure) => ({
  reason: failure.reason,
  exitCode: failure.exitCode,
});

interface RecordingEngineDiagnosticsShape {
  readonly record: (
    event: RecordingEngineDiagnostic & { readonly sessionId: string }
  ) => Effect.Effect<void>;
}

// Lifecycle metadata only. Raw recording engine output can contain captured text and credentials.
// Keep at most two 128 KiB files, including across recorder launches.
export class RecordingEngineDiagnostics extends Context.Service<
  RecordingEngineDiagnostics,
  RecordingEngineDiagnosticsShape
>()("@recount/desktop/RecordingEngineDiagnostics") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      RecordingEngineDiagnostics,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const lock = yield* Semaphore.make(1);

        const filename = path.join(
          directory,
          "recording-engine-diagnostics.jsonl"
        );

        const previous = `${filename}.previous`;
        let hasWarned = false;

        return {
          record: (
            event: RecordingEngineDiagnostic & { readonly sessionId: string }
          ) =>
            lock.withPermit(
              Effect.gen(function* () {
                const timestamp = yield* Clock.currentTimeMillis;

                const line = `${JSON.stringify({
                  timestamp,
                  sessionId: event.sessionId,
                  event: event.event,
                  capture: event.capture,
                  subject: event.subject,
                  reason: event.reason,
                  pid: event.pid,
                  exitCode: event.exitCode,
                  consecutiveFailures: event.consecutiveFailures,
                })}\n`;

                yield* fs.makeDirectory(directory, {
                  recursive: true,
                  mode: 0o700,
                });

                if (yield* fs.exists(filename)) {
                  yield* fs.chmod(filename, 0o600);

                  if (
                    (yield* fs.stat(filename)).size +
                      BigInt(Buffer.byteLength(line)) >
                    128n * 1024n
                  ) {
                    yield* fs.remove(previous, { force: true });
                    yield* fs.rename(filename, previous);
                  }
                }

                yield* fs.writeFileString(filename, line, {
                  flag: "a",
                  mode: 0o600,
                });
              }).pipe(
                Effect.timeout("1 second"),
                Effect.matchEffect({
                  onSuccess: () => Effect.void,
                  onFailure: () =>
                    Effect.suspend(() => {
                      if (hasWarned) {
                        return Effect.void;
                      }

                      hasWarned = true;

                      return Effect.logWarning(
                        "[recorder] recording engine diagnostics could not be written."
                      );
                    }),
                })
              )
            ),
        };
      })
    );
}
