import { createDrawerHandle } from "@recount/ui/drawer";
import { Effect } from "effect";

import { isMobileViewport } from "#lib/is-mobile-viewport.ts";

import { setDeviceSetting } from "./device-settings.ts";

export const navigationSheetHandle = createDrawerHandle();

export const setIsNavigationSidebarOpen = Effect.fnUntraced(function* (
  isOpen: boolean
) {
  if (isMobileViewport()) {
    if (isOpen) {
      navigationSheetHandle.open(null);
    } else {
      navigationSheetHandle.close();
    }

    return;
  }

  yield* setDeviceSetting("isSidebarOpen", isOpen);
});
