import type { WorkspaceId } from "@recount/kernel";
import { Array, DateTime, Effect } from "effect";
import { Atom } from "effect/reactivity";

import { calendarDayCountAtom } from "#atoms/settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-entries.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { getCalendarDays } from "./calendar/layout/calendar-time-scale.ts";

/**
 * Loads whole weeks around the visible days, so moving the focused day within them needs no
 * load. The calendar and its work suggestions share this query.
 */
export const calendarTimeEntriesQuery = Atom.family(
  (workspaceId: WorkspaceId) =>
    Atom.make(
      Effect.fnUntraced(function* (get) {
        const { focusedDay } = get(calendarSelectionAtom);
        const dayCount = get(calendarDayCountAtom);
        const { weekStartsOn } = yield* get.result(getUserPreferencesQuery);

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

        return yield* get.result(
          listTimeEntriesQuery(workspaceId, {
            start: DateTime.toUtc(start),
            end: DateTime.toUtc(end),
          })
        );
      })
    )
);
