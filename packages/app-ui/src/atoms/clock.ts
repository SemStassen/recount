import { DateTime } from "effect";
import { Atom } from "effect/reactivity";

export const developerClockOffsetMillisAtom = Atom.make(0).pipe(Atom.keepAlive);

export const nowUtcMinuteAtom = Atom.make((get) =>
  DateTime.makeUnsafe(
    DateTime.nowUnsafe().epochMilliseconds + get(developerClockOffsetMillisAtom)
  ).pipe(DateTime.startOf("minute"))
).pipe(
  Atom.withRefresh("1 second"),
  Atom.withEquality<DateTime.Utc>(DateTime.Equivalence)
);
