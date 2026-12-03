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
  readonly icon: IconComponent;
  readonly to: WorkspacePageTo;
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

interface SettingsPage {
  readonly label: string;
  readonly to: Extract<WorkspacePageTo, `/$workspaceSlug/settings/${string}`>;
  readonly permission: WorkspacePermission | null;
}

export interface SettingsPageGroup {
  readonly label: string;
  readonly pages: ReadonlyArray<SettingsPage>;
}

const settingsPageGroups: ReadonlyArray<SettingsPageGroup> = [
  {
    label: "Account",
    pages: [
      {
        label: "Profile",
        to: "/$workspaceSlug/settings/profile",
        permission: null,
      },
      {
        label: "Preferences",
        to: "/$workspaceSlug/settings/preferences",
        permission: null,
      },
      {
        label: "Recorded activity",
        to: "/$workspaceSlug/settings/recorded-activity",
        permission: null,
      },
    ],
  },
  {
    label: "Workspace",
    pages: [
      {
        label: "General",
        to: "/$workspaceSlug/settings/workspace",
        permission: workspacePagePermissions.workspaceSettings,
      },
      {
        label: "Members",
        to: "/$workspaceSlug/settings/members",
        permission: workspacePagePermissions.membersSettings,
      },
      {
        label: "Billing",
        to: "/$workspaceSlug/settings/billing",
        permission: workspacePagePermissions.billingSettings,
      },
      {
        label: "Integrations",
        to: "/$workspaceSlug/settings/integrations",
        permission: workspacePagePermissions.integrationsSettings,
      },
      {
        label: "Imports",
        to: "/$workspaceSlug/settings/imports",
        permission: workspacePagePermissions.importsSettings,
      },
    ],
  },
];

function useCanOpenPage() {
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);

  return (page: { readonly permission: WorkspacePermission | null }) =>
    page.permission === null || hasPermission(role, page.permission);
}

export function useWorkspacePages(): ReadonlyArray<WorkspacePage> {
  const canOpenPage = useCanOpenPage();

  return workspacePages.filter(canOpenPage);
}

export function useSettingsPageGroups(): ReadonlyArray<SettingsPageGroup> {
  const canOpenPage = useCanOpenPage();

  return settingsPageGroups.flatMap(({ label, pages }) => {
    const openablePages = pages.filter(canOpenPage);

    return openablePages.length === 0 ? [] : [{ label, pages: openablePages }];
  });
}
