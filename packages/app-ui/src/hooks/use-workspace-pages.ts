import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { hotkeys } from "#lib/hotkeys.ts";
import { workspacePagePermissions } from "#lib/require-workspace-permission.ts";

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
  readonly permission: WorkspacePermission | null;
}

const workspacePages: ReadonlyArray<WorkspacePage> = [
  {
    label: "Time entries",
    icon: Icons.Calendar,
    to: "/$workspaceSlug",
    hotkey: hotkeys.goToTimeEntries,
    permission: null,
  },
  {
    label: "Reports",
    icon: Icons.Chart,
    to: "/$workspaceSlug/reports",
    hotkey: hotkeys.goToReports,
    permission: null,
  },
  {
    label: "Projects",
    icon: Icons.Folder,
    to: "/$workspaceSlug/projects",
    hotkey: hotkeys.goToProjects,
    permission: workspacePagePermissions.projects,
  },
  {
    label: "Clients",
    icon: Icons.UserGroup,
    to: "/$workspaceSlug/clients",
    hotkey: hotkeys.goToClients,
    permission: workspacePagePermissions.clients,
  },
  {
    label: "Activities",
    icon: Icons.Tag,
    to: "/$workspaceSlug/activities",
    hotkey: hotkeys.goToActivities,
    permission: workspacePagePermissions.activities,
  },
  {
    label: "Spend",
    icon: Icons.Wallet,
    to: "/$workspaceSlug/spend",
    hotkey: hotkeys.goToSpend,
    permission: workspacePagePermissions.spend,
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
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);

  return pages.filter(
    (page) => page.permission === null || hasPermission(role, page.permission)
  );
}

export function useWorkspacePages(): ReadonlyArray<WorkspacePage> {
  return useAllowedPages(workspacePages);
}

export function useSettingsPages(): ReadonlyArray<SettingsPage> {
  return useAllowedPages(settingsPages);
}
