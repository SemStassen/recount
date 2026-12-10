import { Config, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import { app, ipcMain } from "electron";

import { desktopSignals } from "../ipc/contracts.ts";
import { AgentActivityService } from "./agent-activity/agent-activity-service.ts";
import { AgentActivityStore } from "./agent-activity/agent-activity-store.ts";
import { backgroundGenerationLayer } from "./daily-review/background-generation.ts";
import { BackgroundWorkConditions } from "./daily-review/background-work-conditions.ts";
import { DailyReviewStore } from "./daily-review/daily-review-store.ts";
import { reviewReminderLayer } from "./daily-review/review-reminder.ts";
import { MainWindow } from "./main-window.ts";
import { recorderPowerEventsLayer } from "./recorder/power-events.ts";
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
import { trayLayer } from "./tray.ts";
import { workSuggestionGenerationLocalLayer } from "./work-suggestions/work-suggestion-generation.local.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "./work-suggestions/work-suggestion-store.ts";

export const desktopLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = app.getPath("userData");

    const resourcesDirectory = app.isPackaged
      ? process.resourcesPath
      : path.join(app.getAppPath(), "resources");

    const executablePath = yield* Config.String("SCREENPIPE_EXECUTABLE").pipe(
      Config.withDefault(screenpipeExecutablePath(path, resourcesDirectory))
    );

    const isPackagedForMac = app.isPackaged && process.platform === "darwin";

    const recorder = Recorder.layer().pipe(
      Layer.provide(RecorderPreferenceStore.layer(dataDirectory)),
      Layer.provide(
        recordingEngineScreenpipeLayer(
          {
            executablePath,
            dataDirectory: path.join(dataDirectory, "screenpipe"),
            searchPath: isPackagedForMac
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

    const reviewDirectory = path.join(dataDirectory, "daily-review");
    const agentActivityDirectory = path.join(dataDirectory, "agent-activity");
    const homeDirectory = app.getPath("home");

    const agentActivityLayer = Layer.unwrap(
      Effect.gen(function* () {
        const mainWindow = yield* MainWindow;

        return AgentActivityService.layer(
          {
            claudeProjectsDirectory: path.join(
              homeDirectory,
              ".claude",
              "projects"
            ),
            codexSessionsDirectory: path.join(
              homeDirectory,
              ".codex",
              "sessions"
            ),
            codexArchivedSessionsDirectory: path.join(
              homeDirectory,
              ".codex",
              "archived_sessions"
            ),
          },
          () => {
            mainWindow.signal(desktopSignals.agentActivityChanged);
          }
        );
      })
    );

    return Layer.mergeAll(
      desktopIpcLayer(ipcMain),
      reviewReminderLayer,
      backgroundGenerationLayer.pipe(
        Layer.provide(BackgroundWorkConditions.layer)
      ),
      trayLayer,
      recorderPowerEventsLayer
    ).pipe(
      Layer.provideMerge(agentActivityLayer),
      Layer.provideMerge(suggestions),
      Layer.provideMerge(
        Layer.mergeAll(
          AgentActivityStore.layer(agentActivityDirectory),
          WorkSuggestionStore.layer(reviewDirectory),
          DailyReviewStore.layer(reviewDirectory)
        )
      ),
      Layer.provideMerge(MainWindow.layer),
      Layer.provideMerge(recorder)
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));
