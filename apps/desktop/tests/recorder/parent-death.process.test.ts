import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Effect, Path, Schedule, Stream } from "effect";
import { ChildProcess } from "effect/process";

import { makeFakeScreenpipe } from "../harness/screenpipe/fake-screenpipe.ts";

// Covers the owner PID Recount passes on launch; the fake models Screenpipe's
// PID watcher, so this does not cover the native watcher itself.
it.live("Screenpipe exits when Recount crashes", () =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const fake = yield* makeFakeScreenpipe({ captureEnabled: true });

    const recount = yield* ChildProcess.make(
      "bun",
      [
        yield* path.fromFileUrl(
          new URL(
            "../harness/screenpipe/recorder-host-process.ts",
            import.meta.url
          )
        ),
      ],
      {
        env: {
          RECOUNT_DESKTOP_DATA_DIR: fake.directory,
          SCREENPIPE_EXECUTABLE: fake.executablePath,
          FAKE_SCREENPIPE_LOG: fake.logPath,
        },
        extendEnv: true,
        stderr: "inherit",
        forceKillAfter: "1 second",
      }
    );

    yield* recount.stdout.pipe(
      Stream.decodeText(),
      Stream.splitLines,
      Stream.filter((line) => line === "ready"),
      Stream.runHead
    );
    const [screenpipe] = yield* fake.pids;
    expect(screenpipe).toBeDefined();

    // The crash skips Recount's finalizers; this one keeps a regression from leaking the fake.
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        try {
          process.kill(screenpipe ?? -1, "SIGKILL");
        } catch {
          // Already gone, as expected.
        }
      })
    );
    yield* recount.kill({ killSignal: "SIGKILL" });

    // Nothing signals another process's exit, so poll within a bound.
    const isRunning = yield* Effect.sync(() => {
      try {
        process.kill(screenpipe ?? -1, 0);

        return true;
      } catch {
        return false;
      }
    }).pipe(
      Effect.repeat({
        schedule: Schedule.spaced("50 millis"),
        until: (running) => !running,
      }),
      Effect.timeout("3 seconds")
    );

    expect(isRunning).toBe(false);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
);
