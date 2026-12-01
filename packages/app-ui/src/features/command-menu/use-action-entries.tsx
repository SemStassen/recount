import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { bindAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { pageActionsAtom } from "#action/page-actions.ts";
import { useRunAction } from "#action/use-run-action.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { addSpendAction } from "#features/spend/spend-actions.ts";
import {
  useSettingsPages,
  useWorkspacePages,
} from "#hooks/use-workspace-pages.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";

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
      readonly kind: "action";
      readonly runKey?: string | undefined;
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

const createActions: ReadonlyArray<Action<undefined>> = [
  createProjectAction,
  createClientAction,
  createActivityAction,
  bindAction(addSpendAction, null),
];

function toActionGroup(
  id: string,
  label: string,
  actions: ReadonlyArray<Action<undefined>>,
  runAction: ReturnType<typeof useRunAction>
): CommandMenuEntryGroup {
  return {
    id,
    label,
    items: actions.flatMap((action) => {
      if (!runAction.isAvailable(action, undefined)) {
        return [];
      }

      return [
        {
          kind: "action",
          id: `${id}:${action.id}`,
          label: action.label(undefined).full,
          searchText: `${action.label(undefined).full} ${label}`,
          icon: <action.icon />,
          hotkey: action.hotkey,
          runKey: action.runKey(undefined),
          run: () => {
            runAction.run(action, undefined);
          },
        },
      ];
    }),
  };
}

export function useActionEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const currentWorkspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const runAction = useRunAction();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const pageActions = useAtomValue(pageActionsAtom);

  const onScreen = pageActions
    .toReversed()
    .map((group) =>
      toActionGroup(`page:${group.id}`, group.title, group.actions, runAction)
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
          kind: "action",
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
      {
        id: "workspace-actions",
        label: "Actions",
        items: [
          {
            kind: "action",
            id: "workspace:create",
            label: "Create a workspace",
            searchText: "Create a workspace new",
            icon: <Icons.Plus />,
            run: () => {
              void navigate({ to: "/create-workspace" });
            },
          },
        ],
      },
    ],
  };

  const goTo: ReadonlyArray<CommandMenuEntry> = [
    ...workspacePages.map((page): CommandMenuEntry => ({
      kind: "action",
      id: `go-to:${page.to}`,
      label: `Go to ${page.label}`,
      searchText: `Go to ${page.label}`,
      icon: <page.icon />,
      hotkey: page.hotkey,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
    ...settingsPages.map((page): CommandMenuEntry => ({
      kind: "action",
      id: `go-to:${page.to}`,
      label: `Go to ${page.label} settings`,
      searchText: `Go to ${page.label} settings ${page.group}`,
      icon: <Icons.Settings />,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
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
      page: switchWorkspacePage,
    },
  ];

  return [
    ...onScreen,
    { id: "go-to", label: "Go to", items: goTo },
    toActionGroup("create", "Create", createActions, runAction),
  ].filter((group) => group.items.length > 0);
}
