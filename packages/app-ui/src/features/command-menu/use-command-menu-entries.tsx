import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useActionRunner } from "#action/action-runner.tsx";
import type { ActionRunner } from "#action/action-runner.tsx";
import { bindAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { createWorkspaceAction } from "#action/create-workspace-action.ts";
import { pageActionsAtom } from "#action/use-page-actions.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { signOutSessionAction } from "#features/auth/sign-out-session-action.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { createSpendAction } from "#features/spend/spend-actions.ts";
import { contactSupportAction } from "#features/support/contact-support-action.ts";
import { useSettingsPages, useWorkspacePages } from "#hooks/use-app-pages.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { hotkeys } from "#lib/hotkeys.ts";

interface CommandMenuEntryBase {
  readonly id: string;
  readonly label: string;
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly detail?: string | undefined;
}

export interface CommandMenuPage {
  readonly id: string;
  readonly title: string;
  readonly placeholder?: string | undefined;
  readonly groups: ReadonlyArray<CommandMenuEntryGroup>;
}

export type CommandMenuEntry =
  | (CommandMenuEntryBase & {
      readonly kind: "command";
      readonly run: () => void;
    })
  | (CommandMenuEntryBase & {
      readonly kind: "page";
      readonly page: CommandMenuPage;
    });

export interface CommandMenuEntryGroup {
  readonly id: string;
  readonly label: string;
  readonly entries: ReadonlyArray<CommandMenuEntry>;
}

function toActionEntries(
  groupId: string,
  groupLabel: string,
  actions: ReadonlyArray<Action<undefined>>,
  actionRunner: ActionRunner
): ReadonlyArray<CommandMenuEntry> {
  return actions.flatMap((action): ReadonlyArray<CommandMenuEntry> => {
    if (!actionRunner.isAvailable(action, undefined)) {
      return [];
    }

    const label = action.label(undefined).full;

    return [
      {
        kind: "command",
        id: `${groupId}:${action.id}`,
        label,
        searchText: `${label} ${groupLabel}`,
        icon: <action.icon />,
        hotkey: action.hotkey,
        run: () => {
          actionRunner.run(action, undefined);
        },
      },
    ];
  });
}

function toActionGroup(
  id: string,
  label: string,
  actions: ReadonlyArray<Action<undefined>>,
  actionRunner: ActionRunner
): CommandMenuEntryGroup {
  return {
    id,
    label,
    entries: toActionEntries(id, label, actions, actionRunner),
  };
}

export function useCommandMenuEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const currentWorkspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const actionRunner = useActionRunner();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const pageActions = useAtomValue(pageActionsAtom);

  const onScreenNavigationEntries = pageActions
    .filter((group) => group.title === "Navigation")
    .flatMap((group) =>
      toActionEntries(
        `page:${group.id}`,
        group.title,
        group.actions,
        actionRunner
      )
    );

  const onScreen = pageActions
    .filter((group) => group.title !== "Navigation")
    .toReversed()
    .map((group) =>
      toActionGroup(
        `page:${group.id}`,
        group.title,
        group.actions,
        actionRunner
      )
    );

  const switchWorkspacePage: CommandMenuPage = {
    id: "switch-workspace",
    title: "Switch workspace",
    placeholder: "Switch workspace…",
    groups: [
      {
        id: "workspaces",
        label: "Workspaces",
        entries: workspaces.map((workspace) => ({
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

  const navigation: ReadonlyArray<CommandMenuEntry> = [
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
    ...onScreenNavigationEntries,
  ];

  const workspaceEntries: ReadonlyArray<CommandMenuEntry> = [
    {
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
    },
    ...toActionEntries(
      "workspace",
      "Workspace",
      [createWorkspaceAction],
      actionRunner
    ),
  ];

  return [
    ...onScreen,
    { id: "navigation", label: "Navigation", entries: navigation },
    { id: "workspace", label: "Workspace", entries: workspaceEntries },
    toActionGroup("project", "Project", [createProjectAction], actionRunner),
    toActionGroup("client", "Client", [createClientAction], actionRunner),
    toActionGroup("activity", "Activity", [createActivityAction], actionRunner),
    toActionGroup(
      "spend",
      "Spend",
      [bindAction(createSpendAction, null)],
      actionRunner
    ),
    toActionGroup("help", "Help", [contactSupportAction], actionRunner),
    toActionGroup("account", "Account", [signOutSessionAction], actionRunner),
  ].filter((group) => group.entries.length > 0);
}
