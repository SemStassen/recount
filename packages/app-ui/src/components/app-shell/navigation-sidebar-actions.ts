import { createDrawerHandle } from "@recount/ui/drawer";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import { setDeviceSetting } from "#atoms/device-settings.ts";
import { hotkeys } from "#lib/hotkeys.ts";
import { isMobileViewport } from "#lib/is-mobile-viewport.ts";

export const navigationSidebarSheetHandle = createDrawerHandle();

const setIsNavigationSidebarOpen = Effect.fnUntraced(function* (
  isOpen: boolean
) {
  if (isMobileViewport()) {
    if (isOpen) {
      navigationSidebarSheetHandle.open(null);
    } else {
      navigationSidebarSheetHandle.close();
    }

    return;
  }

  yield* setDeviceSetting("isNavigationSidebarOpen", isOpen);
});

export const openNavigationSidebarAction = defineAction({
  id: "navigation-sidebar.open",
  label: "Open navigation sidebar",
  icon: Icons.PanelLeft,
  hotkey: hotkeys.navigationSidebar,
  isAvailable: () => true,
  run: () => setIsNavigationSidebarOpen(true),
});

export const closeNavigationSidebarAction = defineAction({
  id: "navigation-sidebar.close",
  label: "Close navigation sidebar",
  icon: Icons.PanelLeft,
  hotkey: hotkeys.navigationSidebar,
  isAvailable: () => true,
  run: () => setIsNavigationSidebarOpen(false),
});
