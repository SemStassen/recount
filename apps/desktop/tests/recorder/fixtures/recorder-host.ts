// A headless process harness; production singleton and OS integration belong to Electron.
import * as NodeServices from "@effect/platform-node/NodeServices";
import {
  Config,
  Deferred,
  Effect,
  FileSystem,
  Layer,
  Path,
  Stream,
} from "effect";
import { FetchHttpClient } from "effect/http";

import { Recorder } from "../../../src/main/recorder/recorder.ts";
import { screenpipeRecorderLayer } from "./screenpipe-recorder.ts";

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

await Effect.runPromise(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    // oxlint-disable-next-line typescript/no-invalid-void-type -- A void type argument on a call is valid; Oxlint only allows it on type references.
    const stopping = yield* Deferred.make<void>();

    const terminate = () => {
      Deferred.doneUnsafe(stopping, Effect.void);
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        process.on("SIGTERM", terminate);
        process.on("SIGINT", terminate);
      }),
      () =>
        Effect.sync(() => {
          process.removeListener("SIGTERM", terminate);
          process.removeListener("SIGINT", terminate);
        })
    );

    const dataDirectory = yield* Config.String("RECOUNT_DESKTOP_DATA_DIR");
    const recorder = yield* Recorder;

    yield* recorder.captureStatusChanges.pipe(
      Stream.filter((status) => status.capture.phase === "ready"),
      Stream.take(1),
      Stream.runDrain,
      // Signals the parent test that the engine is running.
      Effect.andThen(
        fs.writeFileString(path.join(dataDirectory, "recorder-ready.txt"), "")
      ),
      Effect.forkScoped
    );

    yield* recorder.run.pipe(Effect.raceFirst(Deferred.await(stopping)));
  }).pipe(
    Effect.scoped,
    Effect.provide(
      screenpipeRecorderLayer.pipe(Layer.provideMerge(dependencies))
    )
  )
);
