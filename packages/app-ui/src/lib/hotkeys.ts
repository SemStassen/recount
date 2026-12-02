import type { Hotkey, HotkeySequence } from "@tanstack/react-hotkeys";

export const hotkeys = {
  commandMenu: "Mod+K",
  navigationSidebar: "[",
  detailsSidebar: "]",
  switchWorkspace: ["O", "W"],
  goToTimeEntries: ["G", "T"],
  goToReports: ["G", "R"],
  goToProjects: ["G", "P"],
  goToClients: ["G", "C"],
  goToActivities: ["G", "A"],
  goToSpend: ["G", "S"],
} as const satisfies Record<string, Hotkey | HotkeySequence>;
