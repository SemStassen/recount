// Runs the production Recorder over the fake Screenpipe in its own process, so a
// test can kill it without finalizers, as a crash does. It prints "ready" when
// capture runs. The Electron singleton and OS integration are not used.
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { CaptureStatus } from "@recount/app-ui/host";
import { Config, Effect, Layer, Stream } from "effect";
import { FetchHttpClient } from "effect/http";

import { Recorder } from "../../../src/main/recorder/recorder.ts";
import { fakeScreenpipeSpawner } from "./fake-screenpipe.ts";
import { screenpipeRecorderLayer } from "./screenpipe-recorder.ts";

const program = Effect.gen(function* () {
  const recorder = yield* Recorder;

  yield* recorder.captureStatusChanges.pipe(
    Stream.filter((status) => CaptureStatus.isAnyOf(["Ready"])(status.capture)),
    Stream.runHead,
    Effect.andThen(
      Effect.sync(() => {
        process.stdout.write("ready\n");
      })
    ),
    Effect.forkScoped
  );

  yield* recorder.run;
});

const fakeScreenpipeSpawnerLayer = Layer.unwrap(
  Effect.gen(function* () {
    const logPath = yield* Config.String("FAKE_SCREENPIPE_LOG");

    return fakeScreenpipeSpawner({ mode: "healthy", logPath });
  })
);

NodeRuntime.runMain(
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
