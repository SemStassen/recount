import type { Hotkey } from "@tanstack/react-hotkeys";

export const hotkeys = {
  calendarDayView: "Shift+D",
  calendarWeekView: "Shift+W",
  commandMenu: "Mod+K",
  navigationSidebar: "[",
  projectPropertiesPanel: "]",
  switchWorkspace: ["O", "W"],
  goToTimeEntries: ["G", "T"],
  goToReports: ["G", "R"],
  goToProjects: ["G", "P"],
  goToClients: ["G", "C"],
  goToActivities: ["G", "A"],
  goToSpend: ["G", "S"],
} as const satisfies Record<string, Hotkey>;
