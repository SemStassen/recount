import type { WorkspaceId } from "@recount/kernel";
import { Array, DateTime, Effect } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";

import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { listTimeEntriesQuery } from "#atoms/time-entry.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { addCalendarDays, weekdayIndex } from "#lib/date-time.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";
import { getCalendarDays } from "./calendar/layout/calendar-time-scale.ts";

const weekTimeEntriesQuery = (
  workspaceId: WorkspaceId,
  weekStart: DateTime.Zoned
) =>
  listTimeEntriesQuery(workspaceId, {
    start: DateTime.toUtc(weekStart),
    end: DateTime.toUtc(addCalendarDays(weekStart, 7)),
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

export const waitForCalendarTimeEntries = Effect.gen(function* () {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;
  const { id } = yield* CurrentWorkspace;

  yield* AtomRegistry.getResult(atomRegistry, calendarTimeEntriesQuery(id), {
    suspendOnWaiting: true,
  }).pipe(Effect.ignore);
});
