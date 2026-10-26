import type { Weekday } from "@recount/kernel";
import type { DateTime } from "effect";

import { getCalendarDays } from "./calendar-time-scale.ts";
import type { CalendarView } from "./calendar-time-scale.ts";

interface CalendarLaneDescriptor {
  readonly kind: "recorded" | "suggested";
  readonly day: DateTime.Zoned;
}

/** The timeline's ordered lanes. Suggestions are available only in day view. */
export function getCalendarLanes(
  focusedDay: DateTime.Zoned,
  view: CalendarView,
  weekStartsOn: Weekday,
  hasWorkSuggestions: boolean
): Array<CalendarLaneDescriptor> {
  const lanes: Array<CalendarLaneDescriptor> = getCalendarDays(
    focusedDay,
    view,
    weekStartsOn
  ).map((day) => ({ kind: "recorded", day }));

  if (view === "day" && hasWorkSuggestions) {
    lanes.push({ kind: "suggested", day: focusedDay });
  }

  return lanes;
}
