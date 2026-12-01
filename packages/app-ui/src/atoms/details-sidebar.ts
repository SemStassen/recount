import { Atom } from "effect/reactivity";

export interface DetailsSidebarControl {
  readonly isOpen: boolean;
  readonly setIsOpen: (isOpen: boolean) => void;
}

export const detailsSidebarAtom = Atom.make<DetailsSidebarControl | null>(
  null
).pipe(Atom.keepAlive);
