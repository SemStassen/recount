import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { RecordingEngineDiagnostics } from "./recording-engine-diagnostics.ts";

describe("recording engine diagnostics", () => {
  it.live(
    "rotates bounded owner-only lifecycle metadata and excludes extra payloads",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fileSystem.makeTempDirectoryScoped();

        const filename = path.join(
          directory,
          "recording-engine-diagnostics.jsonl"
        );

        yield* fileSystem.writeFileString(filename, "x".repeat(128 * 1024), {
          mode: 0o644,
        });

        yield* Effect.gen(function* () {
          const recordingEngineDiagnostics = yield* RecordingEngineDiagnostics;

          const event = {
            event: "failed" as const,
            sessionId: "session-1",
            reason: "processExited" as const,
            exitCode: 7,
            cause: "secret OCR text and token",
          };

          yield* recordingEngineDiagnostics.record(event);
          const content = yield* fileSystem.readFileString(filename);
          expect(content).toContain('"exitCode":7');
          expect(content).not.toContain("secret");
          expect((yield* fileSystem.stat(`${filename}.previous`)).size).toBe(
            128n * 1024n
          );

          if (process.platform !== "win32") {
            expect((yield* fileSystem.stat(filename)).mode % 0o1000).toBe(
              0o600
            );
            expect(
              (yield* fileSystem.stat(`${filename}.previous`)).mode % 0o1000
            ).toBe(0o600);
          }

          // A new recorder session preserves the existing bounded log.
          yield* recordingEngineDiagnostics.record({
            event: "starting",
            sessionId: "session-2",
          });
          expect(
            (yield* fileSystem.readFileString(filename))
              .split("\n")
              .filter(Boolean)
          ).toHaveLength(2);
        }).pipe(Effect.provide(RecordingEngineDiagnostics.layer(directory)));
      }).pipe(Effect.provide(NodeServices.layer))
  );

  it.live("diagnostic storage failures do not fail capture operations", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fileSystem.makeTempDirectoryScoped();
      const blocked = path.join(directory, "not-a-directory");
      yield* fileSystem.writeFileString(blocked, "blocked");
      yield* Effect.gen(function* () {
        const recordingEngineDiagnostics = yield* RecordingEngineDiagnostics;
        yield* recordingEngineDiagnostics.record({
          event: "starting",
          sessionId: "session",
        });
        yield* recordingEngineDiagnostics.record({
          event: "failed",
          sessionId: "session",
          reason: "spawnFailed",
        });
      }).pipe(Effect.provide(RecordingEngineDiagnostics.layer(blocked)));
    }).pipe(Effect.provide(NodeServices.layer))
  );
});
