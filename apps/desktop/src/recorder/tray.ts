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

const captureStatusLabel = (status: RecordedActivityStatus) => {
  let label = `Screen capture ${status.captureState}`;

  if (status.captureState === "ready") {
    label = "Screen capture ready";
  }

  if (status.captureState === "permissionRequired") {
    label = "Screen recording permission required";
  }

  if (!status.captureEnabled) {
    label = "Screen capture disabled";
  }

  return label;
};

const createTrayMenu = (
  status: RecordedActivityStatus,
  recorder: Context.Service.Shape<typeof Recorder>,
  run: (
    effect: Effect.Effect<
      unknown,
      unknown,
      ChildProcessSpawner.ChildProcessSpawner
    >
  ) => void
) => {
  const label = captureStatusLabel(status);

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
        status.captureState === "failed" ||
        status.captureState === "permissionRequired" ||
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
    {
      label: "Quit Recount Completely",
      click: () => {
        run(
          recorder.shutdown.pipe(
            Effect.andThen(quitApplication),
            Effect.ensuring(
              Effect.sync(() => {
                app.quit();
              })
            )
          )
        );
      },
    },
  ]);
};

/** Acquires tray controls for the recorder lifetime. */
export const RecorderTrayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;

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
      const label = captureStatusLabel(status);

      tray.setToolTip(`Recount — ${label}`);
      tray.setContextMenu(createTrayMenu(status, recorder, run));
    });

    yield* refresh.pipe(
      Effect.andThen(Effect.sleep("1 second")),
      Effect.forever,
      Effect.forkScoped
    );
  })
);
