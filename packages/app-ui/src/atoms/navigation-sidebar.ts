import { Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { isMobileViewport } from "#lib/is-mobile-viewport.ts";

import { setDeviceSetting } from "./device-settings.ts";

// The mobile sheet covers the page, so it starts closed and is not persisted.
export const isNavigationSheetOpenAtom = Atom.make(false).pipe(Atom.keepAlive);

export const setIsNavigationSidebarOpen = Effect.fnUntraced(function* (
  isOpen: boolean
) {
  if (isMobileViewport()) {
    const atomRegistry = yield* AtomRegistry.AtomRegistry;

    atomRegistry.set(isNavigationSheetOpenAtom, isOpen);

    return;
  }

  yield* setDeviceSetting("isSidebarOpen", isOpen);
});
