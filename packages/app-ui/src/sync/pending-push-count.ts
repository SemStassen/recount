import { Atom } from "effect/reactivity";

/** The Command pushes that have no outcome yet, also the ones waiting for an earlier push. */
export const pendingPushCountAtom = Atom.make(0).pipe(Atom.keepAlive);
