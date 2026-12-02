import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useActionRunner } from "#action/action-provider.tsx";
import type { ActionRunner } from "#action/action-provider.tsx";
import { bindAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { pageActionsAtom } from "#action/page-actions.ts";
import {
  detailsSidebarAtom,
  navigationSidebarAtom,
} from "#atoms/sidebar-controls.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { signOutSessionAction } from "#features/auth/sign-out-session-action.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { createSpendAction } from "#features/spend/spend-actions.ts";
import { supportDialogHandle } from "#features/support/support-dialog.tsx";
import {
  useSettingsPages,
  useWorkspacePages,
} from "#hooks/use-workspace-pages.ts";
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
      readonly kind: "item";
      readonly run: () => void;
    })
  | (CommandMenuEntryBase & {
      readonly kind: "page";
      readonly page: CommandMenuPage;
    });

export interface CommandMenuEntryGroup {
  readonly id: string;
  readonly label: string;
  readonly items: ReadonlyArray<CommandMenuEntry>;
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
    items: actions.flatMap((action) => {
      if (!actionRunner.isAvailable(action, undefined)) {
        return [];
      }

      return [
        {
          kind: "item",
          id: `${id}:${action.id}`,
          label: action.label(undefined).full,
          searchText: `${action.label(undefined).full} ${label}`,
          icon: <action.icon />,
          hotkey: action.hotkey,
          run: () => {
            actionRunner.run(action, undefined);
          },
        },
      ];
    }),
  };
}

export function useCommandMenuEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const currentWorkspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const navigationSidebar = useAtomValue(navigationSidebarAtom);
  const detailsSidebar = useAtomValue(detailsSidebarAtom);
  const actionRunner = useActionRunner();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const pageActions = useAtomValue(pageActionsAtom);

  const onScreen = pageActions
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
        items: workspaces.map((workspace) => ({
          kind: "item",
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
      kind: "item",
      id: `navigation:${page.to}`,
      label: `Go to ${page.label}`,
      searchText: `Go to ${page.label} Navigation`,
      icon: <page.icon />,
      hotkey: page.hotkey,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
    ...settingsPages.map((page): CommandMenuEntry => {
      const label =
        page.label === "General"
          ? "Go to Workspace settings"
          : `Go to ${page.label} settings`;

      return {
        kind: "item",
        id: `navigation:${page.to}`,
        label,
        searchText: `${label} ${page.group} Navigation`,
        icon: <Icons.Settings />,
        run: () => {
          void navigate({ to: page.to });
        },
      };
    }),
    ...(navigationSidebar === null
      ? []
      : [
          {
            kind: "item" as const,
            id: "navigation:sidebar",
            label: navigationSidebar.isOpen
              ? "Close navigation sidebar"
              : "Open navigation sidebar",
            searchText:
              "Close navigation sidebar Open navigation sidebar Navigation",
            icon: <Icons.PanelLeft />,
            hotkey: hotkeys.navigationSidebar,
            run: () => {
              navigationSidebar.setIsOpen(!navigationSidebar.isOpen);
            },
          },
        ]),
    ...(detailsSidebar === null
      ? []
      : [
          {
            kind: "item" as const,
            id: "navigation:details-sidebar",
            label: detailsSidebar.isOpen
              ? "Close details sidebar"
              : "Open details sidebar",
            searchText: "Close details sidebar Open details sidebar Navigation",
            icon: <Icons.PanelRight />,
            hotkey: hotkeys.detailsSidebar,
            run: () => {
              detailsSidebar.setIsOpen(!detailsSidebar.isOpen);
            },
          },
        ]),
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
    {
      kind: "item",
      id: "workspace:create",
      label: "New workspace",
      searchText: "New workspace Create workspace",
      icon: <Icons.Plus />,
      run: () => {
        void navigate({ to: "/create-workspace" });
      },
    },
  ];

  const helpEntries: ReadonlyArray<CommandMenuEntry> = [
    {
      kind: "item",
      id: "help:contact",
      label: "Contact us",
      searchText: "Contact us Help Support Feedback",
      icon: <Icons.Edit />,
      run: () => {
        supportDialogHandle.open(null);
      },
    },
  ];

  return [
    ...onScreen,
    { id: "navigation", label: "Navigation", items: navigation },
    { id: "workspace", label: "Workspace", items: workspaceEntries },
    toActionGroup("project", "Project", [createProjectAction], actionRunner),
    toActionGroup("client", "Client", [createClientAction], actionRunner),
    toActionGroup("activity", "Activity", [createActivityAction], actionRunner),
    toActionGroup(
      "spend",
      "Spend",
      [bindAction(createSpendAction, null)],
      actionRunner
    ),
    { id: "help", label: "Help", items: helpEntries },
    toActionGroup("account", "Account", [signOutSessionAction], actionRunner),
  ].filter((group) => group.items.length > 0);
}
