import { Atom } from "effect/unstable/reactivity";

export const nowSecondsAtom = Atom.make(() =>
  Math.floor(Date.now() / 1000)
).pipe(Atom.withRefresh("1 second"));

export const nowMinutesAtom = Atom.make((get) =>
  Math.floor(get(nowSecondsAtom) / 60)
);
