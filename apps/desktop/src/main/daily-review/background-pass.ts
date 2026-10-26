import { workSuggestionDayRange } from "@recount/app-ui/host";
import type {
  ActiveWorkspace,
  WorkSuggestionDayRange,
} from "@recount/app-ui/host";
import { generateUUID } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { Recorder } from "../recorder/recorder.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "../work-suggestions/work-suggestion-store.ts";
import { BackgroundWorkConditions } from "./background-work-conditions.ts";
import { DailyReviewStore } from "./daily-review-store.ts";

/**
 * Adds what finished since the day's last run and tells an open window to re-read it. Fails only
 * when another run holds the host; other failures, defects included, are logged and the next run
 * tries again.
 */
export const continueDay = Effect.fn("desktop/continueDay")(
  function* (dayRange: WorkSuggestionDayRange, { catalog }: ActiveWorkspace) {
    const host = yield* WorkSuggestionHost;
    const window = yield* MainWindow;

    yield* host.generate({
      runId: generateUUID(),
      scope: "remaining",
      ...dayRange,
      ...catalog,
    });
    window.signal(desktopSignals.dayChanged);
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
 * One background pass. It removes expired suggestions, then, for the active Workspace, finishes
 * the latest earlier day a pass left unfinished (the Mac slept, the app quit) and brings today up
 * to date. Generation runs only while recorded history can be read, background generation is
 * enabled, and the Mac allows it. Recording may be off: work recorded earlier still needs suggestions.
 * A run underway holds the host, so the pass leaves the rest to the next one.
 */
export const generateInBackground = Effect.fn("desktop/generateInBackground")(
  function* (now: DateTime.DateTime) {
    const suggestionStore = yield* WorkSuggestionStore;
    const dailyReviewStore = yield* DailyReviewStore;
    const host = yield* WorkSuggestionHost;
    const recorder = yield* Recorder;
    const conditions = yield* BackgroundWorkConditions;

    yield* suggestionStore.deleteExpired(now.epochMilliseconds);

    const { settings, activeWorkspace } = yield* dailyReviewStore.get;
    const { historyAvailability } = yield* recorder.getCaptureStatus;

    if (
      !settings.backgroundGeneration ||
      activeWorkspace === null ||
      historyAvailability !== "available" ||
      !(yield* conditions.allowsWork)
    ) {
      return;
    }

    const nowZoned = DateTime.setZone(now, activeWorkspace.calendarZone);
    const today = workSuggestionDayRange(activeWorkspace.workspaceId, nowZoned);

    const { through } = yield* host.listForDay({
      workspaceId: activeWorkspace.workspaceId,
      start: 0,
      end: today.start,
    });

    if (through !== null && through < today.start) {
      yield* continueDay(
        workSuggestionDayRange(
          activeWorkspace.workspaceId,
          DateTime.setZone(
            DateTime.makeUnsafe(through),
            activeWorkspace.calendarZone
          )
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
