import { Atom } from "effect/reactivity";

export interface SidebarControl {
  readonly isOpen: boolean;
  readonly setIsOpen: (isOpen: boolean) => void;
}

export const navigationSidebarAtom = Atom.make<SidebarControl | null>(
  null
).pipe(Atom.keepAlive);

export const detailsSidebarAtom = Atom.make<SidebarControl | null>(null).pipe(
  Atom.keepAlive
);
