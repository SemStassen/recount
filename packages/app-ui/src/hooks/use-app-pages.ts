import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import type { IconComponent } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { hotkeys } from "#lib/hotkeys.ts";
import { workspaceRoutePermissions } from "#lib/require-workspace-permission.ts";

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
}

const pagePermissions: Partial<Record<WorkspacePageTo, WorkspacePermission>> =
  workspaceRoutePermissions;

const workspacePages: ReadonlyArray<WorkspacePage> = [
  {
    label: "Time entries",
    icon: Icons.Calendar,
    to: "/$workspaceSlug",
    hotkey: hotkeys.goToTimeEntries,
  },
  {
    label: "Reports",
    icon: Icons.Chart,
    to: "/$workspaceSlug/reports",
    hotkey: hotkeys.goToReports,
  },
  {
    label: "Projects",
    icon: Icons.Folder,
    to: "/$workspaceSlug/projects",
    hotkey: hotkeys.goToProjects,
  },
  {
    label: "Clients",
    icon: Icons.UserGroup,
    to: "/$workspaceSlug/clients",
    hotkey: hotkeys.goToClients,
  },
  {
    label: "Activities",
    icon: Icons.Tag,
    to: "/$workspaceSlug/activities",
    hotkey: hotkeys.goToActivities,
  },
  {
    label: "Spend",
    icon: Icons.Wallet,
    to: "/$workspaceSlug/spend",
    hotkey: hotkeys.goToSpend,
  },
];

interface SettingsPage {
  readonly label: string;
  readonly to: Extract<WorkspacePageTo, `/$workspaceSlug/settings/${string}`>;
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
      },
      {
        label: "Preferences",
        to: "/$workspaceSlug/settings/preferences",
      },
      {
        label: "Security & access",
        to: "/$workspaceSlug/settings/security",
      },
      {
        label: "Recorded activity",
        to: "/$workspaceSlug/settings/recorded-activity",
      },
    ],
  },
  {
    label: "Workspace",
    pages: [
      {
        label: "General",
        to: "/$workspaceSlug/settings/workspace",
      },
      {
        label: "Members",
        to: "/$workspaceSlug/settings/members",
      },
      {
        label: "Billing",
        to: "/$workspaceSlug/settings/billing",
      },
      {
        label: "Integrations",
        to: "/$workspaceSlug/settings/integrations",
      },
      {
        label: "Imports",
        to: "/$workspaceSlug/settings/imports",
      },
    ],
  },
];

function useCanOpenPage() {
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);

  return (page: { readonly to: WorkspacePageTo }) => {
    const permission = pagePermissions[page.to];

    return permission === undefined || hasPermission(role, permission);
  };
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
