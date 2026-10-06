import { DateTime } from "effect";
import { Atom } from "effect/unstable/reactivity";

import { startOfDayInZone } from "#lib/utils/date-time.ts";

/** The date shown by the calendar, shared by its header and views. */
export const selectedCalendarDayZonedAtom = Atom.make(
  startOfDayInZone(DateTime.nowUnsafe(), DateTime.zoneMakeLocal())
);
