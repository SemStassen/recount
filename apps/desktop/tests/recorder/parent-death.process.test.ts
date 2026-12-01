import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, Path, Schedule, Stream } from "effect";
import { ChildProcess } from "effect/process";

import { makeFakeScreenpipe } from "../harness/screenpipe/fake-screenpipe.ts";

describe("Recount crash", () => {
  // Tests the owner PID that Recount sends on launch. The fake models Screenpipe's
  // PID watcher, so this test does not cover the native watcher.
  it.live("Screenpipe exits when Recount crashes", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const fake = yield* makeFakeScreenpipe({ isCaptureEnabled: true });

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

      assert.isDefined(
        screenpipe,
        "Recount reported ready without starting Screenpipe."
      );

      // The crash skips Recount's finalizers. This finalizer stops a regression from leaking the fake.
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          try {
            process.kill(screenpipe, "SIGKILL");
          } catch {
            // Already gone, as expected.
          }
        })
      );
      yield* recount.kill({ killSignal: "SIGKILL" });

      // Nothing signals another process's exit, so poll the fake's log within a bound.
      const sawOwnerExit = yield* fake.sawOwnerExit.pipe(
        Effect.repeat({
          schedule: Schedule.spaced("50 millis"),
          until: (observedExit) => observedExit,
        }),
        Effect.timeoutOrElse({
          duration: "3 seconds",
          orElse: () => Effect.succeed(false),
        })
      );

      expect(sawOwnerExit, "Screenpipe kept running after Recount died.").toBe(
        true
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
