import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";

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

export interface SettingsPage {
  readonly label: string;
  readonly group: "Account" | "Workspace";
  readonly to:
    | "/$workspaceSlug/settings/profile"
    | "/$workspaceSlug/settings/preferences"
    | "/$workspaceSlug/settings/recorded-activity"
    | "/$workspaceSlug/settings/workspace"
    | "/$workspaceSlug/settings/members"
    | "/$workspaceSlug/settings/billing"
    | "/$workspaceSlug/settings/integrations"
    | "/$workspaceSlug/settings/imports";
  /** The route guard asks for the same permission. */
  readonly permission: WorkspacePermission | null;
}

const settingsPages: ReadonlyArray<SettingsPage> = [
  {
    label: "Profile",
    group: "Account",
    to: "/$workspaceSlug/settings/profile",
    permission: null,
  },
  {
    label: "Preferences",
    group: "Account",
    to: "/$workspaceSlug/settings/preferences",
    permission: null,
  },
  {
    label: "Recorded activity",
    group: "Account",
    to: "/$workspaceSlug/settings/recorded-activity",
    permission: null,
  },
  {
    label: "General",
    group: "Workspace",
    to: "/$workspaceSlug/settings/workspace",
    permission: "manageWorkspace",
  },
  {
    label: "Members",
    group: "Workspace",
    to: "/$workspaceSlug/settings/members",
    permission: "manageWorkspaceMembers",
  },
  {
    label: "Billing",
    group: "Workspace",
    to: "/$workspaceSlug/settings/billing",
    permission: "manageBilling",
  },
  {
    label: "Integrations",
    group: "Workspace",
    to: "/$workspaceSlug/settings/integrations",
    permission: "manageIntegrations",
  },
  {
    label: "Imports",
    group: "Workspace",
    to: "/$workspaceSlug/settings/imports",
    permission: "manageImports",
  },
];

function useAllowedPages<
  Page extends { readonly permission: WorkspacePermission | null },
>(pages: ReadonlyArray<Page>): ReadonlyArray<Page> {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return pages.filter(
    (page) => page.permission === null || hasPermission(role, page.permission)
  );
}

/** The Workspace pages that the signed-in Member's role can open, for the sidebar and the command menu. */
export function useWorkspacePages(): ReadonlyArray<WorkspacePage> {
  return useAllowedPages(workspacePages);
}

/** The settings pages that the signed-in Member's role can open, for the settings sidebar. */
export function useSettingsPages(): ReadonlyArray<SettingsPage> {
  return useAllowedPages(settingsPages);
}
