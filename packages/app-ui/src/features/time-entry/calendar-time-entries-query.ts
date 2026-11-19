import type { WorkspaceId } from "@recount/kernel";
import { Array, DateTime } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";

import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-entry.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { weekdayIndex } from "#lib/date-time.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";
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
  (workspaceId: WorkspaceId) => {
    let visibleQueries: ReadonlyArray<Atom.Atom<unknown>> = [];

    return Atom.readable(
      (get) => {
        const { focusedDay } = get(calendarSelectionAtom);
        const dayCount = get(calendarDayCountAtom);

        return AsyncResult.flatMap(
          get(getUserPreferencesQuery),
          ({ weekStartsOn }) => {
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

            const visibleWeeks = DateTime.Equivalence(firstWeek, lastWeek)
              ? [firstWeek]
              : [firstWeek, lastWeek];

            const weekQueries = visibleWeeks.map((weekStart) =>
              weekTimeEntriesQuery(workspaceId, weekStart)
            );

            visibleQueries = weekQueries;

            const timeEntries = AsyncResult.all(
              weekQueries.map((query) => get(query))
            );

            // The neighbours wait for the visible weeks, so they never compete with them.
            if (AsyncResult.isSuccess(timeEntries)) {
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
                  DateTime.startOf(
                    DateTime.add(lastWeek, { weeks: 1 }),
                    "week",
                    week
                  )
                )
              );
            }

            // An entry that crosses into the next week overlaps both weeks.
            return AsyncResult.map(timeEntries, (weeks) =>
              Array.dedupeWith(weeks.flat(), (a, b) => a.id === b.id)
            );
          }
        );
      },
      (refresh) => {
        refresh(getUserPreferencesQuery);

        for (const query of visibleQueries) {
          refresh(query);
        }
      }
    );
  }
);
