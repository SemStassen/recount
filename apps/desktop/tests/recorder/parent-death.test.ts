import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path, Schedule } from "effect";
import { ChildProcess } from "effect/process";

// This exercises the real recorder/session launch path with an inert recording engine.
// The fixture models the PID watcher: this covers owner-PID launch wiring,
// not the Rust watcher implementation or native capture cessation.
it.live(
  "passes the owner PID so the fixture recording engine exits after recorder death",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(directory, "recorder-preferences.json"),
        JSON.stringify({ captureEnabled: true })
      );

      const recorderEntry = yield* path.fromFileUrl(
        new URL("fixtures/recorder-host.ts", import.meta.url)
      );

      const recordingEngineEntry = yield* path.fromFileUrl(
        new URL("fixtures/fake-screenpipe.ts", import.meta.url)
      );

      const recorder = yield* ChildProcess.make("bun", [recorderEntry], {
        env: {
          RECOUNT_DESKTOP_DATA_DIR: directory,
          SCREENPIPE_EXECUTABLE: recordingEngineEntry,
        },
        extendEnv: true,
        stdout: "ignore",
        stderr: "inherit",
        forceKillAfter: "1 second",
      });

      // The host signals readiness through a file; importing it would start a recorder here.
      yield* fs.exists(path.join(directory, "recorder-ready.txt")).pipe(
        Effect.repeat({
          schedule: Schedule.spaced("25 millis"),
          until: (isReady) => isReady,
        }),
        Effect.timeout("10 seconds")
      );

      const recordingEnginePid = Number(
        (yield* fs.readFileString(
          path.join(directory, "recording-engine-starts.txt")
        )).trim()
      );

      expect(
        Number.isInteger(recordingEnginePid) && recordingEnginePid > 0
      ).toBe(true);

      // The recorder is deliberately killed without finalizers. Keep an independent
      // test finalizer so a regression cannot leak its known recording engine process.
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          try {
            process.kill(recordingEnginePid, "SIGKILL");
          } catch {
            // The expected path: the recording engine already exited.
          }
        })
      );
      yield* Effect.sync(() => {
        process.kill(recorder.pid, "SIGKILL");
      });
      // The spawner reports signal termination through its typed error channel.
      yield* recorder.exitCode.pipe(Effect.ignore);
      expect(yield* recorder.isRunning).toBe(false);

      const isRecordingEngineAlive = Effect.sync(() => {
        try {
          process.kill(recordingEnginePid, 0);

          return true;
        } catch {
          return false;
        }
      });

      const isAlive = yield* isRecordingEngineAlive.pipe(
        Effect.repeat({
          schedule: Schedule.spaced("25 millis"),
          until: (alive) => !alive,
        }),
        Effect.timeout("3 seconds")
      );

      expect(isAlive).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  // Allow cold recorder startup; the recording engine exit assertion still has a 3s bound.
  15_000
);
