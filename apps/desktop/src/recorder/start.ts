import { Deferred, Effect } from "effect";
import { app } from "electron";

import { RecorderLayer } from "./composition.ts";
import { Recorder } from "./recorder.ts";

/** Starts the recorder runtime; the role launcher owns bundle loading and early listeners. */
export const startRecorder = Effect.fn("desktop/startRecorder")(function* (
  stopping: Deferred.Deferred<boolean>
) {
  yield* Effect.tryPromise(async () => {
    await app.whenReady();
  });
  app.dock?.hide();

  yield* Effect.gen(function* () {
    const recorder = yield* Recorder;
    yield* recorder.run.pipe(Effect.raceFirst(Deferred.await(stopping)));
  }).pipe(Effect.provide(RecorderLayer));
}, Effect.scoped);
