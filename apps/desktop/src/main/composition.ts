import { Config, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import { app, ipcMain } from "electron";

import { DailyReviewHost } from "./daily-review/daily-review-host.ts";
import { DailyReviewPreferenceStore } from "./daily-review/daily-review-preferences.ts";
import { ReviewNotifierElectronLayer } from "./daily-review/review-notifier.electron.ts";
import { ReviewReminderLayer } from "./daily-review/review-reminder.ts";
import { MainWindow } from "./main-window.ts";
import { RecorderPowerEventsLayer } from "./recorder/power-events.ts";
import { RecorderPreferenceStore } from "./recorder/preference-store.ts";
import { Recorder } from "./recorder/recorder.ts";
import { RecordingEngineDiagnostics } from "./recorder/recording-engine-diagnostics.ts";
import {
  checkScreenCaptureAccess,
  requestScreenCaptureAccess,
} from "./recorder/screen-capture-access.ts";
import { screenpipeExecutablePath } from "./recorder/screenpipe/process.ts";
import { recordingEngineScreenpipeLayer } from "./recorder/screenpipe/session.ts";
import { desktopIpcLayer } from "./register-ipc.ts";
import { TrayLayer } from "./tray.ts";
import { BackgroundGenerationLayer } from "./work-suggestions/background-generation.ts";
import { BackgroundWorkConditionsElectronLayer } from "./work-suggestions/background-work-conditions.electron.ts";
import { workSuggestionGenerationLocalLayer } from "./work-suggestions/work-suggestion-generation.local.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "./work-suggestions/work-suggestion-store.ts";

export const DesktopLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = app.getPath("userData");

    const resourcesDirectory = app.isPackaged
      ? process.resourcesPath
      : path.join(app.getAppPath(), "resources");

    const executablePath = yield* Config.String("SCREENPIPE_EXECUTABLE").pipe(
      Config.withDefault(screenpipeExecutablePath(path, resourcesDirectory))
    );

    const recorder = Recorder.layer().pipe(
      Layer.provide(RecorderPreferenceStore.layer(dataDirectory)),
      Layer.provide(
        recordingEngineScreenpipeLayer(
          {
            executablePath,
            dataDirectory: path.join(dataDirectory, "screenpipe"),
            searchPath:
              app.isPackaged && process.platform === "darwin"
                ? `${path.join(resourcesDirectory, "screenpipe/darwin")}:/usr/bin:/bin:/usr/sbin:/sbin`
                : undefined,
          },
          (access) =>
            access === "request"
              ? requestScreenCaptureAccess
              : checkScreenCaptureAccess
        ).pipe(Layer.provide(RecordingEngineDiagnostics.layer(dataDirectory)))
      )
    );

    const suggestions = WorkSuggestionHost.layer.pipe(
      Layer.provide(
        workSuggestionGenerationLocalLayer(
          path.join(
            resourcesDirectory,
            "work-classifier",
            "recount-work-classifier"
          )
        )
      )
    );

    // Reviewed days hold captured evidence; they stay beside the recorder's local data.
    const reviewDirectory = path.join(dataDirectory, "daily-review");

    return Layer.mergeAll(
      desktopIpcLayer(ipcMain),
      ReviewReminderLayer.pipe(Layer.provide(ReviewNotifierElectronLayer)),
      BackgroundGenerationLayer.pipe(
        Layer.provide(BackgroundWorkConditionsElectronLayer)
      ),
      TrayLayer,
      RecorderPowerEventsLayer
    ).pipe(
      Layer.provideMerge(DailyReviewHost.layer),
      Layer.provideMerge(suggestions),
      Layer.provideMerge(
        Layer.mergeAll(
          WorkSuggestionStore.layer(path.join(reviewDirectory, "suggestions")),
          DailyReviewPreferenceStore.layer(
            path.join(reviewDirectory, "preferences.json")
          )
        )
      ),
      Layer.provideMerge(MainWindow.layer),
      Layer.provideMerge(recorder)
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));
