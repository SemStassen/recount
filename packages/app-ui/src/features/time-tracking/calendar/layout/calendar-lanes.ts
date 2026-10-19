import type { DateTime } from "effect";

import { getCalendarDays } from "./calendar-time-scale.ts";
import type { CalendarView } from "./calendar-time-scale.ts";

interface CalendarLaneDescriptor {
  readonly kind: "recorded" | "suggested";
  readonly day: DateTime.Zoned;
}

/** The timeline's ordered lanes; suggestions are only available in day view. */
export function getCalendarLanes(
  focusedDay: DateTime.Zoned,
  view: CalendarView,
  hasWorkSuggestions: boolean
): Array<CalendarLaneDescriptor> {
  const lanes: Array<CalendarLaneDescriptor> = getCalendarDays(
    focusedDay,
    view
  ).map((day) => ({ kind: "recorded", day }));

  if (view === "day" && hasWorkSuggestions) {
    lanes.push({ kind: "suggested", day: focusedDay });
  }

  return lanes;
}
