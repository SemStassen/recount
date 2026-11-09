import { useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { Array, DateTime } from "effect";

import { calendarDayCountAtom } from "#atoms/settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { getCalendarDays } from "./calendar/layout/calendar-time-scale.ts";

/**
 * Loads whole weeks around the visible days, so moving the focused day within them needs no
 * load. The calendar and its work suggestions share this query.
 */
export function useCalendarTimeEntriesQuery() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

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
