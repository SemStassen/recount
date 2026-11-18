import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

export interface WorkspacePage {
  readonly label: string;
  readonly icon: (typeof Icons)[keyof typeof Icons];
  readonly to:
    | "/$workspaceSlug"
    | "/$workspaceSlug/reports"
    | "/$workspaceSlug/projects"
    | "/$workspaceSlug/clients"
    | "/$workspaceSlug/activities"
    | "/$workspaceSlug/spend";
  readonly hotkey: HotkeySequence;
  /** The route guard asks for the same permission. */
  readonly permission: WorkspacePermission | null;
}

const workspacePages: ReadonlyArray<WorkspacePage> = [
  {
    label: "Time entries",
    icon: Icons.Calendar,
    to: "/$workspaceSlug",
    hotkey: ["G", "T"],
    permission: null,
  },
  {
    label: "Reports",
    icon: Icons.Chart,
    to: "/$workspaceSlug/reports",
    hotkey: ["G", "R"],
    permission: null,
  },
  {
    label: "Projects",
    icon: Icons.Folder,
    to: "/$workspaceSlug/projects",
    hotkey: ["G", "P"],
    permission: "manageProjects",
  },
  {
    label: "Clients",
    icon: Icons.UserGroup,
    to: "/$workspaceSlug/clients",
    hotkey: ["G", "C"],
    permission: "manageClients",
  },
  {
    label: "Activities",
    icon: Icons.Tag,
    to: "/$workspaceSlug/activities",
    hotkey: ["G", "A"],
    permission: "manageActivities",
  },
  {
    label: "Spend",
    icon: Icons.Wallet,
    to: "/$workspaceSlug/spend",
    hotkey: ["G", "S"],
    permission: "manageBilling",
  },
];

/** The Workspace pages that the signed-in Member's role can open, for the sidebar and the command menu. */
export function useWorkspacePages(): ReadonlyArray<WorkspacePage> {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return workspacePages.filter(
    (page) => page.permission === null || hasPermission(role, page.permission)
  );
}
