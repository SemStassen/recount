import { Atom } from "effect/reactivity";

/** True after the server refused this desktop build because it is below the minimum version. */
export const isDesktopOutdatedAtom = Atom.make(false).pipe(Atom.keepAlive);
