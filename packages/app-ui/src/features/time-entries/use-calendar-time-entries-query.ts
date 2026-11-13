import { useAtomValue } from "@effect/atom-react";
import type { Weekday, WorkspaceId } from "@recount/kernel";
import { Array, DateTime, Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import type { CalendarDayCount } from "#atoms/settings.ts";
import { calendarDayCountAtom } from "#atoms/settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-entries.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { getCalendarDays } from "./calendar/layout/calendar-time-scale.ts";

/**
 * Loads whole weeks around the visible days, so moving the focused day within them needs no
 * load. The calendar and its work suggestions share this query.
 */
function calendarTimeEntriesQuery(
  focusedDay: DateTime.Zoned,
  dayCount: CalendarDayCount,
  weekStartsOn: Weekday
) {
  const days = getCalendarDays(focusedDay, dayCount, weekStartsOn);
  const week = { weekStartsOn: weekdayIndex[weekStartsOn] };

  const start = DateTime.startOf(Array.headNonEmpty(days), "week", week);

  const lastWeekStart = DateTime.startOf(
    Array.lastNonEmpty(days),
    "week",
    week
  );

  // Normalize after calendar addition: a skipped midnight must not carry into the next start.
  const end = DateTime.startOf(
    DateTime.add(lastWeekStart, { weeks: 1 }),
    "day"
  );

  return (workspaceId: WorkspaceId) =>
    listTimeEntriesQuery(workspaceId, {
      start: DateTime.toUtc(start),
      end: DateTime.toUtc(end),
    });
}

export function useCalendarTimeEntriesQuery() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  return calendarTimeEntriesQuery(focusedDay, dayCount, weekStartsOn);
}

/** Starts the calendar's time entries load before the page's code has downloaded. */
export const preloadCalendarTimeEntries = Effect.fn(
  "preloadCalendarTimeEntries"
)(function* (workspaceId: WorkspaceId) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;
  const { focusedDay } = atomRegistry.get(calendarSelectionAtom);
  const dayCount = atomRegistry.get(calendarDayCountAtom);

  const { weekStartsOn } = yield* AtomRegistry.getResult(
    atomRegistry,
    getUserPreferencesQuery,
    { suspendOnWaiting: true }
  );

  yield* AtomRegistry.getResult(
    atomRegistry,
    calendarTimeEntriesQuery(focusedDay, dayCount, weekStartsOn)(workspaceId)
  );
});
