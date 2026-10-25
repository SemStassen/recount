import { workSuggestionDayKey } from "@recount/app-ui/host";
import type {
  ActiveWorkspace,
  WorkSuggestionDayKey,
} from "@recount/app-ui/host";
import { generateUUID } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Schedule } from "effect";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { Recorder } from "../recorder/recorder.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { WorkSuggestionStore } from "../work-suggestions/work-suggestion-store.ts";
import { DailyReviewStore } from "./daily-review-store.ts";

/** Whether the Mac can take on work nobody asked for right now, such as when it runs hot. */
export class BackgroundWorkConditions extends Context.Service<
  BackgroundWorkConditions,
  { readonly allowsWork: Effect.Effect<boolean> }
>()("@recount/desktop/BackgroundWorkConditions") {}

/**
 * Adds what finished since the day's last run and tells an open window to re-read it. Failures
 * are logged and the next run tries again. False when another run held the host.
 */
export const continueDay = Effect.fn("desktop/continueDay")(function* (
  key: WorkSuggestionDayKey,
  { catalog }: ActiveWorkspace
) {
  const host = yield* WorkSuggestionHost;
  const window = yield* MainWindow;

  return yield* host
    .generate({ runId: generateUUID(), scope: "remaining", ...key, ...catalog })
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
    yield* (yield* WorkSuggestionStore)
      .prune(now.epochMilliseconds)
      .pipe(Effect.ignore);

    const store = yield* DailyReviewStore;
    const settings = yield* store.settings.get;
    const { activeWorkspace } = yield* store.state.get;

    const host = yield* WorkSuggestionHost;
    const { historyAvailability } = yield* (yield* Recorder).getCaptureStatus;
    const conditions = yield* BackgroundWorkConditions;

    if (
      !settings.backgroundGeneration ||
      activeWorkspace === null ||
      historyAvailability !== "available" ||
      !(yield* conditions.allowsWork)
    ) {
      return;
    }

    const nowZoned = DateTime.setZone(now, activeWorkspace.calendarZone);
    const today = workSuggestionDayKey(activeWorkspace.workspaceId, nowZoned);

    const yesterday = workSuggestionDayKey(
      activeWorkspace.workspaceId,
      DateTime.subtract(DateTime.startOf(nowZoned, "day"), { hours: 12 })
    );

    const { generation } = yield* host.getDay(yesterday);

    if (generation !== null && generation.through < yesterday.end) {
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
