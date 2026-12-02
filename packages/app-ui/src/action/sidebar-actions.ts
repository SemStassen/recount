import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import {
  isProjectPropertiesPanelOpenAtom,
  isSidebarOpenAtom,
} from "#atoms/device-settings.ts";
import { hotkeys } from "#lib/hotkeys.ts";

import { defineAction } from "./action.ts";

// The mobile sheet covers the page, so it starts closed and is not persisted.
export const isMobileSidebarOpenAtom = Atom.make(false).pipe(Atom.keepAlive);

interface NavigationSidebarState {
  readonly isOpen: boolean;
  readonly isMobile: boolean;
}

export const toggleNavigationSidebarAction =
  defineAction<NavigationSidebarState>({
    id: "navigation-sidebar.toggle",
    label: ({ isOpen }) =>
      isOpen ? "Close navigation sidebar" : "Open navigation sidebar",
    icon: Icons.PanelLeft,
    hotkey: hotkeys.navigationSidebar,
    runKey: () => "navigation-sidebar",
    isAvailable: () => true,
    run: Effect.fnUntraced(function* ({ isOpen, isMobile }) {
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      atomRegistry.set(
        isMobile ? isMobileSidebarOpenAtom : isSidebarOpenAtom,
        !isOpen
      );
    }),
  });

export const toggleDetailsSidebarAction = defineAction<boolean>({
  id: "details-sidebar.toggle",
  label: (isOpen) =>
    isOpen ? "Close details sidebar" : "Open details sidebar",
  icon: Icons.PanelRight,
  hotkey: hotkeys.detailsSidebar,
  runKey: () => "details-sidebar",
  isAvailable: () => true,
  run: Effect.fnUntraced(function* (isOpen) {
    const atomRegistry = yield* AtomRegistry.AtomRegistry;

    atomRegistry.set(isProjectPropertiesPanelOpenAtom, !isOpen);
  }),
});
