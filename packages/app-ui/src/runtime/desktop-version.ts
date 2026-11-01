import { Atom } from "effect/reactivity";

export const isDesktopOutdatedAtom = Atom.make(false).pipe(Atom.keepAlive);
