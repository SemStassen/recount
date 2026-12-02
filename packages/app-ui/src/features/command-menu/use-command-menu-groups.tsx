import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";

import { useActionRunner } from "#action/action-runner.tsx";
import { onScreenActionsAtom } from "#action/on-screen-actions.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useSettingsPages, useWorkspacePages } from "#hooks/use-app-pages.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { hotkeys } from "#lib/hotkeys.ts";

import { commandMenuCatalogue } from "./command-menu-catalogue.ts";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuPage,
} from "./command-menu-entry.tsx";
import { composeCommandMenuGroups } from "./compose-command-menu-groups.ts";

export function useCommandMenuGroups(): ReadonlyArray<CommandMenuEntryGroup> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const currentWorkspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const actionRunner = useActionRunner();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const onScreenActions = useAtomValue(onScreenActionsAtom);

  const switchWorkspacePage: CommandMenuPage = {
    id: "switch-workspace",
    title: "Switch workspace",
    placeholder: "Switch workspace…",
    groups: [
      {
        id: "workspaces",
        label: "Workspaces",
        items: workspaces.map((workspace) => ({
          kind: "command",
          id: `workspace:${workspace.id}`,
          label: workspace.name,
          searchText: `${workspace.name} ${workspace.slug}`,
          icon: (
            <AppAvatar
              imageUrl={workspace.logoUrl}
              name={workspace.name}
              shape="square"
              size="sm"
            />
          ),
          detail: workspace.id === currentWorkspace.id ? "Current" : undefined,
          run: () => {
            void navigate({
              to: "/$workspaceSlug",
              params: { workspaceSlug: workspace.slug },
            });
          },
        })),
      },
    ],
  };

  const navigationEntries: ReadonlyArray<CommandMenuEntry> = [
    ...workspacePages.map((page): CommandMenuEntry => ({
      kind: "command",
      id: `navigation:${page.to}`,
      label: page.commandMenuLabel,
      searchText: `${page.commandMenuLabel} Navigation`,
      icon: <page.icon />,
      hotkey: page.hotkey,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
    ...settingsPages.map((page): CommandMenuEntry => ({
      kind: "command",
      id: `navigation:${page.to}`,
      label: page.commandMenuLabel,
      searchText: `${page.commandMenuLabel} ${page.group} Navigation`,
      icon: <Icons.Settings />,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
  ];

  const switchWorkspaceEntry: CommandMenuEntry = {
    kind: "page",
    id: "workspace:switch",
    label: "Switch workspace",
    searchText: `Switch workspace ${currentWorkspace.name}`,
    icon: (
      <AppAvatar
        imageUrl={currentWorkspace.logoUrl}
        name={currentWorkspace.name}
        shape="square"
        size="sm"
      />
    ),
    detail: currentWorkspace.name,
    hotkey: hotkeys.switchWorkspace,
    page: switchWorkspacePage,
  };

  return composeCommandMenuGroups({
    onScreenActions,
    catalogue: commandMenuCatalogue,
    leadingEntries: {
      navigation: navigationEntries,
      workspace: [switchWorkspaceEntry],
    },
    actionRunner,
  });
}
