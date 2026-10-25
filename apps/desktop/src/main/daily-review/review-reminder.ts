import type { DailyReviewSettings } from "@recount/app-ui/host";
import { Context, DateTime, Effect, Layer, Schedule } from "effect";

import { desktopSignals } from "../../ipc/contracts.ts";
import { MainWindow } from "../main-window.ts";
import {
  continueDay,
  localDay,
} from "../work-suggestions/background-generation.ts";
import { WorkSuggestionHost } from "../work-suggestions/work-suggestion-host.ts";
import { DailyReviewHost } from "./daily-review-host.ts";
import { DailyReviewPreferenceStore } from "./daily-review-preferences.ts";

/** A reminder missed by more than this (the Mac slept, the app was closed) waits for tomorrow. */
const LATE_LIMIT_MINUTES = 60;

/**
 * Whether the reminder should fire at `now`: enabled, a workday (Monday to Friday), at or
 * shortly after its time, and not yet fired today.
 */
export function isReminderDue(
  reminder: DailyReviewSettings["reminder"],
  lastRemindedDayStart: number | null,
  now: DateTime.Zoned
) {
  const { weekDay, hour, minute } = DateTime.toParts(now);
  const minutesLate = hour * 60 + minute - reminder.minutesAfterMidnight;

  return (
    reminder.enabled &&
    weekDay !== 0 &&
    weekDay !== 6 &&
    minutesLate >= 0 &&
    minutesLate <= LATE_LIMIT_MINUTES &&
    DateTime.startOf(now, "day").epochMilliseconds !== lastRemindedDayStart
  );
}

/** Shows a system notification; `onClick` runs when the owner clicks it. */
export class ReviewNotifier extends Context.Service<
  ReviewNotifier,
  {
    readonly show: (
      notification: { readonly title: string; readonly body: string },
      onClick: Effect.Effect<void>
    ) => Effect.Effect<void>;
  }
>()("@recount/desktop/ReviewNotifier") {}

/**
 * Prepares today's review for the active Workspace when it is due: adds what finished since
 * the last run, then notifies only if suggestions are waiting.
 */
export const remindIfDue = Effect.fn("desktop/remindIfDue")(function* (
  now: DateTime.DateTime
) {
  const preferenceStore = yield* DailyReviewPreferenceStore;
  const suggestions = yield* WorkSuggestionHost;
  const dailyReview = yield* DailyReviewHost;
  const notifier = yield* ReviewNotifier;
  const window = yield* MainWindow;
  const preferences = yield* preferenceStore.get;
  const { activeWorkspace } = preferences;

  if (activeWorkspace === null) {
    return;
  }

  const nowZoned = DateTime.setZone(now, activeWorkspace.calendarZone);

  if (
    !isReminderDue(
      preferences.settings.reminder,
      preferences.lastRemindedDayStart,
      nowZoned
    )
  ) {
    return;
  }

  const key = localDay(activeWorkspace.workspaceId, nowZoned);

  // A run underway holds the host; the next check tries again while the reminder is due.
  if (!(yield* continueDay(key, activeWorkspace))) {
    return;
  }

  yield* preferenceStore.update((current) => ({
    ...current,
    lastRemindedDayStart: key.start,
  }));

  const pending = (yield* suggestions.getDay(key)).suggestions.filter(
    (suggestion) => suggestion.status.kind === "pending"
  );

  if (pending.length === 0) {
    return;
  }

  const pendingMinutes = Math.round(
    pending.reduce((total, { start, end }) => total + end - start, 0) / 60_000
  );

  yield* notifier.show(
    {
      title: "Review your day",
      body: `${pending.length} ${pending.length === 1 ? "suggestion is" : "suggestions are"} waiting, ${Math.floor(pendingMinutes / 60)}h ${String(pendingMinutes % 60).padStart(2, "0")}m in total.`,
    },
    dailyReview.requestDay(key).pipe(
      Effect.andThen(window.openOrFocus),
      Effect.andThen(
        Effect.sync(() => {
          window.signal(desktopSignals.dayRequested);
        })
      ),
      Effect.catchCause((cause) =>
        Effect.logError("[desktop] could not open the review.", cause)
      )
    )
  );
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
