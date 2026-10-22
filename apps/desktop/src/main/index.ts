import * as NodeServices from "@effect/platform-node/NodeServices";
import { Cause, ConfigProvider, Deferred, Effect, Exit, Layer } from "effect";
import { app } from "electron";

import { DesktopLayer } from "./composition.ts";
import { desktopLifecycle } from "./lifecycle.ts";
import { desktopDataDirectory } from "./paths.ts";

const program = Effect.gen(function* () {
  // Profile and singleton setup must finish synchronously, before Electron readiness.
  app.setName("Recount");
  app.setPath("userData", yield* desktopDataDirectory(app.getPath("appData")));

  if (!app.requestSingleInstanceLock()) {
    return;
  }

  // oxlint-disable-next-line typescript/no-invalid-void-type -- A void type argument on a call is valid; Oxlint only allows it on type references.
  const quitting = yield* Deferred.make<void>();

  const quit = () => {
    Deferred.doneUnsafe(quitting, Effect.void);
  };

  // Quitting closes the process scope first, which stops capture and Screenpipe.
  const beforeQuit = (event: Electron.Event) => {
    event.preventDefault();
    quit();
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on("before-quit", beforeQuit);
      process.on("SIGTERM", quit);
      process.on("SIGINT", quit);
    }),
    () =>
      Effect.sync(() => {
        app.removeListener("before-quit", beforeQuit);
        process.removeListener("SIGTERM", quit);
        process.removeListener("SIGINT", quit);
      })
  );

  yield* Effect.gen(function* () {
    yield* Effect.tryPromise(async () => {
      await app.whenReady();
    });
    yield* desktopLifecycle.pipe(Effect.provide(DesktopLayer));
  }).pipe(Effect.raceFirst(Deferred.await(quitting)));
}).pipe(
  Effect.scoped,
  // Keep explicit empty values distinct from missing configuration for validation.
  Effect.provide(
    Layer.merge(
      NodeServices.layer,
      ConfigProvider.layer(
        ConfigProvider.fromEnv({ preserveEmptyStrings: true })
      )
    )
  ),
  Effect.onExit((exit) =>
    Effect.gen(function* () {
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
        yield* Effect.logError("[desktop] runtime failed.", exit.cause);
        app.exit(1);

        return;
      }

      app.exit(0);
    })
  )
);

// Start bootstrap synchronously, then let Electron's event loop drive the root
// fiber. Awaiting the process lifetime here could block the readiness it awaits.
Effect.runFork(program);
