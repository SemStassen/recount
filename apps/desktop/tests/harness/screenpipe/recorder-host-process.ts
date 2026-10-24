// Runs the production Recorder over the fake Screenpipe in a process of its own,
// so a test can kill it without finalizers, as a crash would. It prints "ready"
// once capture runs. Electron's singleton and OS integration are not involved.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Config, Deferred, Effect, Layer, Stream } from "effect";
import { FetchHttpClient } from "effect/http";

import { Recorder } from "../../../src/main/recorder/recorder.ts";
import { fakeScreenpipeSpawner } from "./fake-screenpipe.ts";
import { screenpipeRecorderLayer } from "./screenpipe-recorder.ts";

const program = Effect.gen(function* () {
  const stopping = yield* Deferred.make<boolean>();

  const stop = () => {
    Deferred.doneUnsafe(stopping, Effect.succeed(true));
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      process.on("SIGTERM", stop);
      process.on("SIGINT", stop);
    }),
    () =>
      Effect.sync(() => {
        process.removeListener("SIGTERM", stop);
        process.removeListener("SIGINT", stop);
      })
  );

  const recorder = yield* Recorder;

  yield* recorder.captureStatusChanges.pipe(
    Stream.filter((status) => status.capture.phase === "ready"),
    Stream.runHead,
    Effect.andThen(
      Effect.sync(() => {
        process.stdout.write("ready\n");
      })
    ),
    Effect.forkScoped
  );

  yield* recorder.run.pipe(Effect.raceFirst(Deferred.await(stopping)));
});

const fakeScreenpipeSpawnerLayer = Layer.unwrap(
  Effect.gen(function* () {
    const logPath = yield* Config.String("FAKE_SCREENPIPE_LOG");

    return fakeScreenpipeSpawner({ mode: "healthy", logPath });
  })
);

await Effect.runPromise(
  program.pipe(
    Effect.scoped,
    Effect.provide(
      screenpipeRecorderLayer.pipe(
        Layer.provide(fakeScreenpipeSpawnerLayer),
        Layer.provideMerge(
          Layer.merge(NodeServices.layer, FetchHttpClient.layer)
        )
      )
    )
  )
);
