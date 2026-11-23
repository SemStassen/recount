import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { HashMap, Option } from "effect";
import type { ReactNode } from "react";

import { allActionRunsAtom } from "#atoms/action-run.ts";
import type { ActionRunPhase } from "#atoms/action-run.ts";
import { actionScopesAtom } from "#atoms/action-scope.ts";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { addSpendAction } from "#features/spend/spend-actions.ts";
import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import {
  useSettingsPages,
  useWorkspacePages,
} from "#hooks/use-workspace-pages.ts";
import { bindAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";

export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly detail?: string | undefined;
  readonly isDisabled?: boolean | undefined;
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
  viewer: ActionViewer,
  runs: HashMap.HashMap<string, ActionRunPhase>,
  runAction: ReturnType<typeof useRunAction>
): CommandMenuEntryGroup {
  return {
    id,
    label,
    items: actions.flatMap((action) => {
      if (!action.isAvailable(undefined, viewer)) {
        return [];
      }

      return [
        {
          id: `${id}:${action.id}`,
          label: action.label.full,
          searchText: `${action.label.full} ${label}`,
          icon: <action.icon />,
          hotkey: action.hotkey,
          isDisabled: Option.contains(
            HashMap.get(runs, action.runKey(undefined)),
            "working"
          ),
          run: () => {
            runAction(action, undefined);
          },
        },
      ];
    }),
  };
}

export function useActionEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const viewer = useActionViewer();
  const runAction = useRunAction();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const scopes = useAtomValue(actionScopesAtom);
  const runs = useAtomValue(allActionRunsAtom);

  const onScreen = scopes
    .toReversed()
    .map((scope) =>
      toActionGroup(
        `scope:${scope.id}`,
        scope.title,
        scope.actions,
        viewer,
        runs,
        runAction
      )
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
    toActionGroup("create", "Create", createActions, viewer, runs, runAction),
  ].filter((group) => group.items.length > 0);
}
