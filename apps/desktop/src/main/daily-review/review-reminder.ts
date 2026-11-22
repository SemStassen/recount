import { workSuggestionDayRange } from "@recount/app-ui/host";
import { plural, timeRangeDuration } from "@recount/kernel";
import { DateTime, Duration, Effect, Layer, Result, Schedule } from "effect";
import { Notification } from "electron";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { continueDay } from "./background-pass.ts";
import { DailyReviewStore } from "./daily-review-store.ts";
import { isReminderDue } from "./reminder-schedule.ts";

// Electron stops sending clicks for a notification that nothing references.
const shown = new Set<Notification>();

const remindIfDue = Effect.fn("remindIfDue")(function* (
  now: DateTime.DateTime
) {
  const dailyReviewStore = yield* DailyReviewStore;
  const workSuggestionHost = yield* WorkSuggestionHost;
  const mainWindow = yield* MainWindow;
  const context = yield* Effect.context();

  const {
    settings: { reminder },
    activeWorkspace,
    lastRemindedDayStart,
  } = yield* dailyReviewStore.get;

  if (activeWorkspace === null) {
    return;
  }

  const nowZoned = DateTime.setZone(now, activeWorkspace.calendarZone);

  if (!isReminderDue(reminder, lastRemindedDayStart, nowZoned)) {
    return;
  }

  const dayRange = workSuggestionDayRange(
    activeWorkspace.workspaceId,
    nowZoned
  );

  const continued = yield* Effect.result(
    continueDay(dayRange, activeWorkspace)
  );

  // A different run holds the host. While the reminder is due, the next check tries again.
  if (Result.isFailure(continued)) {
    return;
  }

  yield* dailyReviewStore.update((current) => ({
    ...current,
    lastRemindedDayStart: dayRange.range.start.epochMilliseconds,
  }));

  const pending = (yield* workSuggestionHost.listForDay(
    dayRange
  )).suggestions.filter((suggestion) => suggestion.status.kind === "pending");

  if (pending.length === 0) {
    return;
  }

  const pendingMinutes = Math.round(
    pending.reduce(
      (total, { interval }) =>
        total + Duration.toMillis(timeRangeDuration(interval)),
      0
    ) / 60_000
  );

  const openReview = Effect.gen(function* () {
    yield* dailyReviewStore.requestDayToOpen(dayRange);
    yield* mainWindow.openOrFocus;
    mainWindow.signal(desktopSignals.dayToOpen);
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] could not open the review.", cause)
    )
  );

  const notification = new Notification({
    title: "Review your day",
    body: `${plural(pending.length, { one: "1 suggestion is", other: `${pending.length} suggestions are` })} waiting, ${Math.floor(pendingMinutes / 60)}h ${String(pendingMinutes % 60).padStart(2, "0")}m in total.`,
  });

  shown.add(notification);
  notification.once("click", () => {
    shown.delete(notification);
    Effect.runForkWith(context)(openReview);
  });
  notification.once("close", () => {
    shown.delete(notification);
  });
  notification.show();
});

/** Checks every minute. Thus sleep, clock changes and new settings need no new schedule. */
export const reviewReminderLayer = Layer.effectDiscard(
  DateTime.now.pipe(
    Effect.flatMap(remindIfDue),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] review reminder failed.", cause)
    ),
    Effect.repeat(Schedule.spaced("1 minute")),
    Effect.forkScoped
  )
);
