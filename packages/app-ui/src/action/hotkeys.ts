import type { Hotkey } from "@tanstack/react-hotkeys";

export const hotkeys = {
  commandMenu: "Mod+K",
  navigationSidebar: "[",
  detailsSidebar: "]",
  switchWorkspace: ["O", "W"],
} as const satisfies Record<string, Hotkey>;
