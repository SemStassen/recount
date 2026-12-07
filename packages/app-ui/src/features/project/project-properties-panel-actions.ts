import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import { setDeviceSetting } from "#atoms/device-settings.ts";
import { hotkeys } from "#lib/hotkeys.ts";

export const openProjectPropertiesPanelAction = defineAction({
  id: "project-properties-panel.open",
  label: "Open details sidebar",
  icon: Icons.PanelRight,
  hotkey: hotkeys.projectPropertiesPanel,
  isAvailable: () => true,
  run: () => setDeviceSetting("isProjectPropertiesPanelOpen", true),
});

export const closeProjectPropertiesPanelAction = defineAction({
  id: "project-properties-panel.close",
  label: "Close details sidebar",
  icon: Icons.PanelRight,
  hotkey: hotkeys.projectPropertiesPanel,
  isAvailable: () => true,
  run: () => setDeviceSetting("isProjectPropertiesPanelOpen", false),
});
