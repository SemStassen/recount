import type { RecordedActivityStatus } from "@recount/app-ui/host";
import type { Context } from "effect";
import { Effect, FiberSet, Layer } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { app, Menu, nativeImage, Tray } from "electron";

import {
  launchApplication,
  quitApplication,
} from "../shared/application-process.ts";
import { recorderArgument } from "../shared/process-arguments.ts";
import { Recorder } from "./recorder.ts";
import { RecorderUpdater } from "./updater.ts";

const recorderLoginArguments = [recorderArgument];

const createTrayIcon = () => {
  // A template icon with a transparent margin, without a renderer or asset dependency.
  const pixels = Buffer.alloc(16 * 16 * 4);

  for (let y = 3; y < 13; y += 1) {
    for (let x = 3; x < 13; x += 1) {
      if ((x - 7.5) ** 2 + (y - 7.5) ** 2 <= 25) {
        pixels[(y * 16 + x) * 4 + 3] = 255;
      }
    }
  }

  const icon = nativeImage.createFromBitmap(pixels, {
    width: 16,
    height: 16,
  });

  icon.setTemplateImage(true);

  return icon;
};

const captureStatusLabel = ({
  captureEnabled,
  capture,
}: RecordedActivityStatus) => {
  if (!captureEnabled) {
    return "Screen capture disabled";
  }

  if (capture.phase !== "failed") {
    return `Screen capture ${capture.phase}`;
  }

  return capture.reason === "permissionRequired"
    ? "Screen recording permission required"
    : "Screen capture failed";
};

const createTrayMenu = (
  status: RecordedActivityStatus,
  pendingRelease: string | null,
  recorder: Context.Service.Shape<typeof Recorder>,
  updater: Context.Service.Shape<typeof RecorderUpdater>,
  run: (
    effect: Effect.Effect<
      unknown,
      unknown,
      ChildProcessSpawner.ChildProcessSpawner
    >
  ) => void
) => {
  const label = captureStatusLabel(status);

  // Stop capture and the dashboard before this process exits, so nothing
  // keeps running from the app bundle.
  const quitCompletely = (exit: Effect.Effect<void>) => {
    run(
      recorder.shutdown.pipe(
        Effect.andThen(quitApplication),
        Effect.ensuring(exit)
      )
    );
  };

  return Menu.buildFromTemplate([
    { label, enabled: false },
    {
      label: "Open Dashboard",
      click: () => {
        run(launchApplication);
      },
    },
    {
      label: status.captureEnabled
        ? "Disable Screen Capture"
        : "Enable Screen Capture",
      click: () => {
        run(recorder.setCaptureEnabled(!status.captureEnabled));
      },
    },
    {
      label: "Retry startup",
      enabled:
        status.capture.phase === "failed" ||
        status.historyAvailability !== "available",
      click: () => {
        run(recorder.retryCapture);
      },
    },
    ...(process.platform === "darwin" || process.platform === "win32"
      ? [
          {
            label: "Start at Login",
            type: "checkbox" as const,
            checked: app.getLoginItemSettings({ args: recorderLoginArguments })
              .openAtLogin,
            enabled: app.isPackaged,
            click: (item: Electron.MenuItem) => {
              app.setLoginItemSettings({
                openAtLogin: item.checked,
                args: recorderLoginArguments,
              });
            },
          },
        ]
      : []),
    { type: "separator" },
    ...(pendingRelease === null
      ? []
      : [
          {
            label: `Restart to Install ${pendingRelease}`,
            click: () => {
              quitCompletely(updater.install);
            },
          },
        ]),
    {
      label: "Quit Recount Completely",
      click: () => {
        quitCompletely(
          Effect.sync(() => {
            app.quit();
          })
        );
      },
    },
  ]);
};

/** Acquires tray controls for the recorder lifetime. */
export const RecorderTrayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const updater = yield* RecorderUpdater;

    const dispatch =
      yield* FiberSet.makeRuntime<ChildProcessSpawner.ChildProcessSpawner>();

    const run = <A, E>(
      effect: Effect.Effect<A, E, ChildProcessSpawner.ChildProcessSpawner>
    ) => {
      dispatch(
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[recorder] operation failed", cause)
          )
        )
      );
    };

    const tray = new Tray(createTrayIcon());
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    const refresh = Effect.gen(function* () {
      const status = yield* recorder.getCaptureStatus;
      const pendingRelease = yield* updater.pendingRelease;
      const label = captureStatusLabel(status);

      tray.setToolTip(`Recount — ${label}`);
      tray.setContextMenu(
        createTrayMenu(status, pendingRelease, recorder, updater, run)
      );
    });

    yield* refresh.pipe(
      Effect.andThen(Effect.sleep("1 second")),
      Effect.forever,
      Effect.forkScoped
    );
  })
);
