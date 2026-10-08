import { Deferred, Effect, Path, Predicate, Schema } from "effect";
import { app } from "electron";

import type * as RecorderRuntime from "./recorder/start.ts";

const recorderModuleSchema = Schema.Struct({
  startRecorder: Schema.declare<typeof RecorderRuntime.startRecorder>(
    (value): value is typeof RecorderRuntime.startRecorder =>
      Predicate.isFunction(value)
  ),
});

const windowAllClosed = () => {
  /* The recorder intentionally has no window. */
};

/** Load the separately built recorder only when this process selects recorder mode. */
export const loadRecorder = Effect.fn("desktop/loadRecorder")(function* () {
  const stopping = yield* Deferred.make<boolean>();

  const terminate = () => {
    Deferred.doneUnsafe(stopping, Effect.succeed(true));
  };

  const quit = (event: Electron.Event) => {
    event.preventDefault();
    terminate();
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on("before-quit", quit);
      app.on("window-all-closed", windowAllClosed);
      process.on("SIGTERM", terminate);
      process.on("SIGINT", terminate);
    }),
    () =>
      Effect.sync(() => {
        app.removeListener("before-quit", quit);
        app.removeListener("window-all-closed", windowAllClosed);
        process.removeListener("SIGTERM", terminate);
        process.removeListener("SIGINT", terminate);
      })
  );
  const path = yield* Path.Path;

  const entry = yield* path.toFileUrl(
    path.join(app.getAppPath(), "dist/recorder/start.js")
  );

  // Keep the separate recorder build out of the application main process bundle.
  const recorder = yield* Effect.tryPromise(async () => {
    // ast-grep-ignore: no-dynamic-import
    const loaded: unknown = await import(/* @vite-ignore */ entry.href);

    return await Schema.decodeUnknownPromise(recorderModuleSchema)(loaded);
  });

  yield* recorder
    .startRecorder(stopping)
    .pipe(Effect.raceFirst(Deferred.await(stopping)));
}, Effect.scoped);
