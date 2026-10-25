import { workSuggestionDayRange } from "@recount/app-ui/host";
import { DateTime, Effect, Layer, Schedule } from "effect";
import { Notification } from "electron";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { continueDay } from "./background-generation.ts";
import { DailyReviewStore } from "./daily-review-store.ts";
import { isReminderDue } from "./review-reminder.ts";

// Electron stops delivering clicks for notifications nothing references.
const shown = new Set<Notification>();

/**
 * Prepares today's review for the active Workspace when it is due: adds what finished since
 * the last run, then notifies only if suggestions are waiting.
 */
export const remindIfDue = Effect.fn("desktop/remindIfDue")(function* (
  now: DateTime.DateTime
) {
  const store = yield* DailyReviewStore;
  const suggestions = yield* WorkSuggestionHost;
  const window = yield* MainWindow;
  const context = yield* Effect.context();

  const {
    settings: { reminder },
    activeWorkspace,
    lastRemindedDayStart,
  } = yield* store.get;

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

  // A run underway holds the host; the next check tries again while the reminder is due.
  if (!(yield* continueDay(dayRange, activeWorkspace))) {
    return;
  }

  yield* store.update((current) => ({
    ...current,
    lastRemindedDayStart: dayRange.start,
  }));

  const pending = (yield* suggestions.listForDay(dayRange)).suggestions.filter(
    (suggestion) => suggestion.status.kind === "pending"
  );

  if (pending.length === 0) {
    return;
  }

  const pendingMinutes = Math.round(
    pending.reduce((total, { start, end }) => total + end - start, 0) / 60_000
  );

  if (!Notification.isSupported()) {
    return;
  }

  const openReview = store.requestDayToOpen(dayRange).pipe(
    Effect.andThen(window.openOrFocus),
    Effect.andThen(
      Effect.sync(() => {
        window.signal(desktopSignals.dayToOpen);
      })
    ),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] could not open the review.", cause)
    )
  );

  const notification = new Notification({
    title: "Review your day",
    body: `${pending.length} ${pending.length === 1 ? "suggestion is" : "suggestions are"} waiting, ${Math.floor(pendingMinutes / 60)}h ${String(pendingMinutes % 60).padStart(2, "0")}m in total.`,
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

/** Checks every minute, so sleep, clock changes, and new settings need no rescheduling. */
export const ReviewReminderLayer = Layer.effectDiscard(
  DateTime.now.pipe(
    Effect.flatMap(remindIfDue),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] review reminder failed.", cause)
    ),
    Effect.repeat(Schedule.spaced("1 minute")),
    Effect.forkScoped
  )
);
