import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { actionScopesAtom } from "#atoms/action-scope.ts";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { addSpendAction } from "#features/spend/spend-actions.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import {
  useSettingsPages,
  useWorkspacePages,
} from "#hooks/use-workspace-pages.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly detail?: string | undefined;
  readonly runKey?: string | undefined;
  readonly run: () => void;
}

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
  const runAction = useRunAction();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const scopes = useAtomValue(actionScopesAtom);

  const onScreen = scopes
    .toReversed()
    .map((scope) =>
      toActionGroup(`scope:${scope.id}`, scope.title, scope.actions, runAction)
    );

  const goTo: ReadonlyArray<CommandMenuEntry> = [
    ...workspacePages.map((page) => ({
      id: `go-to:${page.to}`,
      label: `Go to ${page.label}`,
      searchText: `Go to ${page.label}`,
      icon: <page.icon />,
      hotkey: page.hotkey,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
    ...settingsPages.map((page) => ({
      id: `go-to:${page.to}`,
      label: `Go to ${page.label} settings`,
      searchText: `Go to ${page.label} settings ${page.group}`,
      icon: <Icons.Settings />,
      run: () => {
        void navigate({ to: page.to });
      },
    })),
  ];

  return [
    ...onScreen,
    { id: "go-to", label: "Go to", items: goTo },
    toActionGroup("create", "Create", createActions, runAction),
  ].filter((group) => group.items.length > 0);
}
