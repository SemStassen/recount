import { DateTime } from "effect";
import { Atom } from "effect/unstable/reactivity";

export const nowUtcSecondAtom = Atom.make(() => DateTime.nowUnsafe()).pipe(
  Atom.withRefresh("1 second")
);

export const nowEpochSecondsAtom = nowUtcSecondAtom.pipe(
  Atom.map((nowUtc) => Math.floor(DateTime.toEpochMillis(nowUtc) / 1000))
);

export const nowUtcMinuteAtom = nowUtcSecondAtom.pipe(
  Atom.map(DateTime.startOf("minute")),
  Atom.withEquality<DateTime.Utc>(DateTime.Equivalence)
);
