import { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { startOfDayInZone } from "#lib/utils/date-time.ts";

import type { CalendarView } from "./calendar-time-scale.ts";
import { createCalendarScale } from "./calendar-time-scale.ts";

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

/** Prevent another Time Entry UI write while a drag submission is in flight. */
export const calendarWritePendingAtom = Atom.make(false);
