import { Context, Effect, FiberSet, Layer } from "effect";
import { app, autoUpdater } from "electron";

import { productionReleasesDomain } from "../../../../deployment/domains.ts";

/**
 * Keeps the installed app current from the release feed. The recorder owns
 * updates because it is the process that is always running; Squirrel.Mac
 * replaces the bundle only after the process that asks for the install exits,
 * so the recorder stops capture and the dashboard before it asks.
 */
export class RecorderUpdater extends Context.Service<
  RecorderUpdater,
  {
    /** The downloaded release waiting for a restart, if any. */
    readonly pendingRelease: Effect.Effect<string | null>;
    /** Quits this process and lets Squirrel.Mac install and relaunch. */
    readonly install: Effect.Effect<void>;
  }
>()("@recount/desktop/RecorderUpdater") {
  static readonly layer = Layer.effect(
    RecorderUpdater,
    Effect.gen(function* () {
      // Development runs from the checkout and Squirrel.Mac only replaces a
      // signed app bundle.
      if (!app.isPackaged || process.platform !== "darwin") {
        return RecorderUpdater.of({
          pendingRelease: Effect.succeed(null),
          install: Effect.void,
        });
      }

      const run = yield* FiberSet.makeRuntime();
      let pendingRelease: string | null = null;

      const downloaded = (
        _event: Electron.Event,
        _releaseNotes: string,
        releaseName: string
      ) => {
        pendingRelease = releaseName;
      };

      const failed = (error: Error) => {
        run(Effect.logWarning("[recorder] update check failed.", error));
      };

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          autoUpdater.on("update-downloaded", downloaded);
          autoUpdater.on("error", failed);
        }),
        () =>
          Effect.sync(() => {
            autoUpdater.removeListener("update-downloaded", downloaded);
            autoUpdater.removeListener("error", failed);
          })
      );

      autoUpdater.setFeedURL({
        url: `https://${productionReleasesDomain}/mac/releases.json`,
        serverType: "json",
      });

      // Squirrel.Mac downloads in the background and reports through events.
      // Checking again after a download can leave it unable to relaunch after
      // installing (Element hit this), so checks stop once one is waiting.
      yield* Effect.sync(() => {
        autoUpdater.checkForUpdates();
      }).pipe(
        Effect.andThen(Effect.sleep("4 hours")),
        Effect.repeat({ while: () => pendingRelease === null }),
        Effect.forkScoped
      );

      return RecorderUpdater.of({
        pendingRelease: Effect.sync(() => pendingRelease),
        install: Effect.sync(() => {
          autoUpdater.quitAndInstall();
        }),
      });
    })
  );
}
