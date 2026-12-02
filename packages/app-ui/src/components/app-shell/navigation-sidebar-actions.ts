import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import { setIsNavigationSidebarOpen } from "#atoms/navigation-sidebar.ts";
import { hotkeys } from "#lib/hotkeys.ts";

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
