import { workSuggestionDayRange } from "@recount/app-ui/host";
import type {
  ActiveWorkspace,
  WorkSuggestionDayRange,
} from "@recount/app-ui/host";
import { generateUUID } from "@recount/kernel";
import { DateTime, Effect, Layer, Schedule } from "effect";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { Recorder } from "../recorder/recorder.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "../work-suggestions/work-suggestion-store.ts";
import { BackgroundWorkConditions } from "./background-work-conditions.ts";
import { DailyReviewStore } from "./daily-review-store.ts";

/**
 * Adds what finished since the day's last run and tells an open window to re-read it. Failures,
 * defects included, are logged and the next run tries again. False when another run held the host.
 */
export const continueDay = Effect.fn("desktop/continueDay")(function* (
  dayRange: WorkSuggestionDayRange,
  { catalog }: ActiveWorkspace
) {
  const host = yield* WorkSuggestionHost;
  const window = yield* MainWindow;

  return yield* host
    .generate({
      runId: generateUUID(),
      scope: "remaining",
      ...dayRange,
      ...catalog,
    })
    .pipe(
      Effect.andThen(
        Effect.sync(() => {
          window.signal(desktopSignals.dayChanged);

          return true;
        })
      ),
      Effect.catch((error) =>
        error.reason === "busy"
          ? Effect.succeed(false)
          : Effect.logWarning(
              "[desktop] background suggestion generation failed.",
              error.reason
            ).pipe(Effect.as(true))
      ),
      Effect.catchDefect((defect) =>
        Effect.logError(
          "[desktop] background suggestion generation failed.",
          defect
        ).pipe(Effect.as(true))
      )
    );
});

/**
 * One background pass. It removes expired suggestions, then, for the active Workspace, finishes
 * yesterday if a run left work in progress at midnight and brings today up to date. Generation
 * runs only while recorded history can be read, background generation is enabled, and the Mac
 * allows it. Recording may be off: work recorded earlier still needs suggestions.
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

    const yesterday = workSuggestionDayRange(
      activeWorkspace.workspaceId,
      DateTime.subtract(DateTime.startOf(nowZoned, "day"), { hours: 12 })
    );

    const { through } = yield* host.listForDay(yesterday);

    if (through !== null && through < yesterday.end) {
      yield* continueDay(yesterday, activeWorkspace);
    }

    yield* continueDay(today, activeWorkspace);
  }
);

/** Every 15 minutes from launch; settings and the active Workspace are read on every pass. */
export const BackgroundGenerationLayer = Layer.effectDiscard(
  DateTime.now.pipe(
    Effect.flatMap(generateInBackground),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] background generation failed.", cause)
    ),
    Effect.repeat(Schedule.spaced("15 minutes")),
    Effect.forkScoped
  )
);
