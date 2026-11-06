import { DateTime } from "effect";
import { Atom } from "effect/reactivity";

/** Set from the developer tools; by default app time follows the system clock. */
export const developerClockOffsetMillisAtom = Atom.make(0).pipe(Atom.keepAlive);

/** Current app time, refreshed every second without rounding the instant. */
const nowUtcAtom = Atom.make((get) => {
  const offsetMillis = get(developerClockOffsetMillisAtom);

  return DateTime.makeUnsafe(
    DateTime.nowUnsafe().epochMilliseconds + offsetMillis
  );
}).pipe(Atom.withRefresh("1 second"));

export const nowEpochSecondsAtom = nowUtcAtom.pipe(
  Atom.map((nowUtc) => Math.floor(DateTime.toEpochMillis(nowUtc) / 1000))
);

export const nowUtcMinuteAtom = nowUtcAtom.pipe(
  Atom.map(DateTime.startOf("minute")),
  Atom.withEquality<DateTime.Utc>(DateTime.Equivalence)
);
