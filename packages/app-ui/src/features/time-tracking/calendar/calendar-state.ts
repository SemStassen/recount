import { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { startOfDayInZone } from "#lib/utils/date-time.ts";

import type { CalendarView } from "./layout/calendar-time-scale.ts";
import { createCalendarScale } from "./layout/calendar-time-scale.ts";

interface CalendarSelection {
  readonly focusedDay: DateTime.Zoned;
  readonly view: CalendarView;
}

/** The focused date and its presentation; visible days are derived from both. */
export const calendarSelectionAtom = Atom.make<CalendarSelection>({
  focusedDay: startOfDayInZone(DateTime.nowUnsafe(), DateTime.zoneMakeLocal()),
  view: "day",
});

export const calendarScaleAtom = Atom.family((day: DateTime.Zoned) =>
  Atom.make((get) => createCalendarScale(day, get(calendarSelectionAtom).view))
);
