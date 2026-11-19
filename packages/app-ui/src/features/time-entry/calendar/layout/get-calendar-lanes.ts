import type { Weekday } from "@recount/kernel";
import type { DateTime } from "effect";

import type { CalendarDayCount } from "#atoms/device-settings.ts";

import { getCalendarDays } from "./calendar-time-scale.ts";

interface CalendarLaneDescriptor {
  readonly kind: "recorded" | "suggested";
  readonly day: DateTime.Zoned;
}

/** The timeline's ordered lanes. Suggestions are available only for a single day. */
export function getCalendarLanes(
  focusedDay: DateTime.Zoned,
  dayCount: CalendarDayCount,
  weekStartsOn: Weekday,
  hasWorkSuggestions: boolean
): Array<CalendarLaneDescriptor> {
  const lanes: Array<CalendarLaneDescriptor> = getCalendarDays(
    focusedDay,
    dayCount,
    weekStartsOn
  ).map((day) => ({ kind: "recorded", day }));

  if (dayCount === 1 && hasWorkSuggestions) {
    lanes.push({ kind: "suggested", day: focusedDay });
  }

  return lanes;
}
