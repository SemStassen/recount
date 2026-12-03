import { DateTime } from "effect";
import { Atom } from "effect/reactivity";

import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { startOfDayInZone } from "#lib/date-time.ts";

import { makeCalendarScale } from "./calendar/layout/calendar-time-scale.ts";

interface CalendarSelection {
  readonly focusedDay: DateTime.Zoned;
}

/** The focused date. The visible days come from it and the day count setting. */
export const calendarSelectionAtom = Atom.make<CalendarSelection>({
  focusedDay: startOfDayInZone(DateTime.nowUnsafe(), DateTime.zoneMakeLocal()),
}).pipe(Atom.keepAlive);

export const calendarScaleAtom = Atom.family((day: DateTime.Zoned) =>
  Atom.make((get) => makeCalendarScale(day, get(calendarDayCountAtom)))
);
