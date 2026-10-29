import { productionReleasesDomain } from "@recount/deployment/domains";
import { Context, Effect, FiberSet, Layer, SubscriptionRef } from "effect";
import type { Stream } from "effect";
import { app, autoUpdater } from "electron";

interface UpdaterShape {
  /** The downloaded release waiting for a restart, then each change. */
  readonly pendingReleaseChanges: Stream.Stream<string | null>;
  /** Quits Recount and lets Squirrel.Mac install and relaunch it. */
  readonly install: Effect.Effect<void>;
}

/**
 * Keeps the installed app current from the release feed. Squirrel.Mac replaces
 * the bundle only after this process exits, so installing quits Recount, which
 * stops capture and Screenpipe first.
 */
export class Updater extends Context.Service<Updater, UpdaterShape>()(
  "@recount/desktop/Updater"
) {
  static readonly layer = Layer.effect(
    Updater,
    Effect.gen(function* () {
      const pendingRelease = yield* SubscriptionRef.make<string | null>(null);

      // Development runs from the checkout and Squirrel.Mac only replaces a
      // signed app bundle.
      if (!app.isPackaged || process.platform !== "darwin") {
        return Updater.of({
          pendingReleaseChanges: SubscriptionRef.changes(pendingRelease),
          install: Effect.void,
        });
      }

      const run = yield* FiberSet.makeRuntime();

      const downloaded = (
        _event: Electron.Event,
        _releaseNotes: string,
        releaseName: string
      ) => {
        run(SubscriptionRef.set(pendingRelease, releaseName));
      };

      const failed = (error: Error) => {
        run(Effect.logWarning("[desktop] update check failed.", error));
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
      // installing, so checks stop once one is waiting.
      yield* Effect.sync(() => {
        autoUpdater.checkForUpdates();
      }).pipe(
        Effect.andThen(Effect.sleep("4 hours")),
        Effect.repeat({
          while: () =>
            SubscriptionRef.get(pendingRelease).pipe(
              Effect.map((release) => release === null)
            ),
        }),
        Effect.forkScoped
      );

      return Updater.of({
        pendingReleaseChanges: SubscriptionRef.changes(pendingRelease),
        // Squirrel.Mac closes the windows and quits through before-quit, which
        // closes the process scope before the process exits.
        install: Effect.sync(() => {
          autoUpdater.quitAndInstall();
        }),
      });
    })
  );
}
