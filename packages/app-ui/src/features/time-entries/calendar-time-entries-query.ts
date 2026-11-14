import type { WorkspaceId } from "@recount/kernel";
import { Array, DateTime, Effect } from "effect";
import { Atom } from "effect/reactivity";

import { calendarDayCountAtom } from "#atoms/settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-entries.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { getCalendarDays } from "./calendar/layout/calendar-time-scale.ts";

const weekTimeEntriesQuery = (
  workspaceId: WorkspaceId,
  weekStart: DateTime.Zoned
) =>
  listTimeEntriesQuery(workspaceId, {
    start: DateTime.toUtc(weekStart),
    // Normalize after calendar addition: a skipped midnight must not carry into the next start.
    end: DateTime.toUtc(
      DateTime.startOf(DateTime.add(weekStart, { weeks: 1 }), "day")
    ),
  });

/**
 * Loads each visible week as its own query, so moving the focused day within a week needs no
 * load. The weeks before and after load in the background, so stepping into them shows their
 * entries at once. The calendar and its work suggestions share this query.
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

        const firstWeek = DateTime.startOf(
          Array.headNonEmpty(days),
          "week",
          week
        );

        const lastWeek = DateTime.startOf(
          Array.lastNonEmpty(days),
          "week",
          week
        );

        get.mount(
          weekTimeEntriesQuery(
            workspaceId,
            DateTime.startOf(
              DateTime.subtract(firstWeek, { weeks: 1 }),
              "week",
              week
            )
          )
        );
        get.mount(
          weekTimeEntriesQuery(
            workspaceId,
            DateTime.startOf(DateTime.add(lastWeek, { weeks: 1 }), "week", week)
          )
        );

        const visibleWeeks = DateTime.Equivalence(firstWeek, lastWeek)
          ? [firstWeek]
          : [firstWeek, lastWeek];

        const timeEntries = yield* Effect.forEach(
          visibleWeeks,
          (weekStart) =>
            get.result(weekTimeEntriesQuery(workspaceId, weekStart)),
          { concurrency: "unbounded" }
        );

        // An entry that crosses into the next week overlaps both weeks.
        return Array.dedupeWith(timeEntries.flat(), (a, b) => a.id === b.id);
      })
    )
);
