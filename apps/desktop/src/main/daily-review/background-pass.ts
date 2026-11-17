import { workSuggestionDayRange } from "@recount/app-ui/host";
import type {
  ActiveWorkspace,
  WorkSuggestionDayRange,
} from "@recount/app-ui/host";
import { generateUuid } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { Recorder } from "../recorder/recorder.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "../work-suggestions/work-suggestion-store.ts";
import { BackgroundWorkConditions } from "./background-work-conditions.ts";
import { DailyReviewStore } from "./daily-review-store.ts";

export const continueDay = Effect.fn("continueDay")(
  function* (dayRange: WorkSuggestionDayRange, { catalog }: ActiveWorkspace) {
    const workSuggestionHost = yield* WorkSuggestionHost;
    const mainWindow = yield* MainWindow;

    yield* workSuggestionHost.generate({
      runId: generateUuid(),
      scope: "remaining",
      ...dayRange,
      ...catalog,
    });
    mainWindow.signal(desktopSignals.dayChanged);
  },
  Effect.catchIf(
    (error) => error.reason !== "busy",
    (error) =>
      Effect.logWarning(
        "[desktop] background suggestion generation failed.",
        error.reason
      )
  ),
  Effect.catchDefect((defect) =>
    Effect.logError(
      "[desktop] background suggestion generation failed.",
      defect
    )
  )
);

/**
 * Finishes the latest earlier day that a pass did not finish (the Mac slept, the app quit), then
 * brings today up to date. Recording can be off, because work recorded earlier still needs
 * suggestions.
 */
export const generateInBackground = Effect.fn("generateInBackground")(
  function* (now: DateTime.DateTime) {
    const workSuggestionStore = yield* WorkSuggestionStore;
    const dailyReviewStore = yield* DailyReviewStore;
    const workSuggestionHost = yield* WorkSuggestionHost;
    const recorder = yield* Recorder;
    const backgroundWorkConditions = yield* BackgroundWorkConditions;

    yield* workSuggestionStore.deleteExpired(DateTime.toUtc(now));

    const { settings, activeWorkspace } = yield* dailyReviewStore.get;
    const { historyAvailability } = yield* recorder.getCaptureStatus;

    if (
      !settings.backgroundGeneration ||
      activeWorkspace === null ||
      historyAvailability !== "available" ||
      !(yield* backgroundWorkConditions.allowsWork)
    ) {
      return;
    }

    const nowZoned = DateTime.setZone(now, activeWorkspace.calendarZone);
    const today = workSuggestionDayRange(activeWorkspace.workspaceId, nowZoned);

    const { through } = yield* workSuggestionHost.listForDay({
      workspaceId: activeWorkspace.workspaceId,
      period: { start: DateTime.makeUnsafe(0), end: today.period.start },
    });

    if (through !== null && DateTime.isLessThan(through, today.period.start)) {
      yield* continueDay(
        workSuggestionDayRange(
          activeWorkspace.workspaceId,
          DateTime.setZone(through, activeWorkspace.calendarZone)
        ),
        activeWorkspace
      );
    }

    yield* continueDay(today, activeWorkspace);
  },
  Effect.catchIf(
    (error) => error.reason === "busy",
    () => Effect.void
  )
);
