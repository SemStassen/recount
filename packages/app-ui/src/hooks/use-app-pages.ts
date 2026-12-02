import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import type { IconComponent } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { hotkeys } from "#lib/hotkeys.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";

import type { FileRouteTypes } from "../routeTree.gen.ts";

type WorkspacePageTo = Exclude<
  Extract<
    FileRouteTypes["to"],
    "/$workspaceSlug" | `/$workspaceSlug/${string}`
  >,
  `/$workspaceSlug/${string}$${string}`
>;

export interface WorkspacePage {
  readonly label: string;
  readonly commandMenuLabel: string;
  readonly icon: IconComponent;
  readonly to: WorkspacePageTo;
  readonly hotkey: HotkeySequence;
  readonly permission: WorkspacePermission | null;
}

const workspacePages: ReadonlyArray<WorkspacePage> = [
  {
    label: "Time entries",
    commandMenuLabel: "Go to Time entries",
    icon: Icons.Calendar,
    to: "/$workspaceSlug",
    hotkey: hotkeys.goToTimeEntries,
    permission: null,
  },
  {
    label: "Reports",
    commandMenuLabel: "Go to Reports",
    icon: Icons.Chart,
    to: "/$workspaceSlug/reports",
    hotkey: hotkeys.goToReports,
    permission: null,
  },
  {
    label: "Projects",
    commandMenuLabel: "Go to Projects",
    icon: Icons.Folder,
    to: "/$workspaceSlug/projects",
    hotkey: hotkeys.goToProjects,
    permission: workspacePagePermissions.projects,
  },
  {
    label: "Clients",
    commandMenuLabel: "Go to Clients",
    icon: Icons.UserGroup,
    to: "/$workspaceSlug/clients",
    hotkey: hotkeys.goToClients,
    permission: workspacePagePermissions.clients,
  },
  {
    label: "Activities",
    commandMenuLabel: "Go to Activities",
    icon: Icons.Tag,
    to: "/$workspaceSlug/activities",
    hotkey: hotkeys.goToActivities,
    permission: workspacePagePermissions.activities,
  },
  {
    label: "Spend",
    commandMenuLabel: "Go to Spend",
    icon: Icons.Wallet,
    to: "/$workspaceSlug/spend",
    hotkey: hotkeys.goToSpend,
    permission: workspacePagePermissions.spend,
  },
];

export interface SettingsPage {
  readonly label: string;
  readonly commandMenuLabel: string;
  readonly group: "Account" | "Workspace";
  readonly to: Extract<WorkspacePageTo, `/$workspaceSlug/settings/${string}`>;
  readonly permission: WorkspacePermission | null;
}

const settingsPages: ReadonlyArray<SettingsPage> = [
  {
    label: "Profile",
    commandMenuLabel: "Go to Profile settings",
    group: "Account",
    to: "/$workspaceSlug/settings/profile",
    permission: null,
  },
  {
    label: "Preferences",
    commandMenuLabel: "Go to Preferences settings",
    group: "Account",
    to: "/$workspaceSlug/settings/preferences",
    permission: null,
  },
  {
    label: "Recorded activity",
    commandMenuLabel: "Go to Recorded activity settings",
    group: "Account",
    to: "/$workspaceSlug/settings/recorded-activity",
    permission: null,
  },
  {
    label: "General",
    commandMenuLabel: "Go to Workspace settings",
    group: "Workspace",
    to: "/$workspaceSlug/settings/workspace",
    permission: workspacePagePermissions.workspaceSettings,
  },
  {
    label: "Members",
    commandMenuLabel: "Go to Members settings",
    group: "Workspace",
    to: "/$workspaceSlug/settings/members",
    permission: workspacePagePermissions.membersSettings,
  },
  {
    label: "Billing",
    commandMenuLabel: "Go to Billing settings",
    group: "Workspace",
    to: "/$workspaceSlug/settings/billing",
    permission: workspacePagePermissions.billingSettings,
  },
  {
    label: "Integrations",
    commandMenuLabel: "Go to Integrations settings",
    group: "Workspace",
    to: "/$workspaceSlug/settings/integrations",
    permission: workspacePagePermissions.integrationsSettings,
  },
  {
    label: "Imports",
    commandMenuLabel: "Go to Imports settings",
    group: "Workspace",
    to: "/$workspaceSlug/settings/imports",
    permission: workspacePagePermissions.importsSettings,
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
