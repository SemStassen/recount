import { useAtomValue } from "@effect/atom-react";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import type { ReactNode } from "react";

import { createActivity } from "#features/activity/activity-actions.ts";
import { createClient } from "#features/client/client-actions.ts";
import { createProject } from "#features/project/project-actions.ts";
import { addSpend } from "#features/spend/spend-actions.ts";
import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";
import { actionScopesAtom } from "#lib/action-scopes-atom.ts";
import { bindAction } from "#lib/action.ts";
import type { ActionViewer, BoundAction } from "#lib/action.ts";

export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly detail?: string | undefined;
  readonly run: () => void;
}

export interface CommandMenuEntryGroup {
  readonly value: string;
  readonly items: ReadonlyArray<CommandMenuEntry>;
}

const createActions = [
  bindAction(createProject, undefined),
  bindAction(createClient, undefined),
  bindAction(createActivity, undefined),
  bindAction(addSpend, null),
];

function toEntries(
  group: string,
  actions: ReadonlyArray<BoundAction>,
  viewer: ActionViewer,
  runAction: ReturnType<typeof useRunAction>
): ReadonlyArray<CommandMenuEntry> {
  return actions.flatMap((action) => {
    if (!action.isAvailable(viewer)) {
      return [];
    }

    const label = action.commandLabel ?? action.label;

    return [
      {
        id: `${group}:${action.id}`,
        label,
        searchText: `${label} ${group}`,
        icon: <action.icon />,
        hotkey: action.hotkey,
        run: () => {
          runAction(action.id, action.run(viewer));
        },
      },
    ];
  });
}

const hotkeyText = (hotkey: Hotkey) => [hotkey].flat().join(" ");

function findHotkeyClashes(
  groups: ReadonlyArray<CommandMenuEntryGroup>
): ReadonlyArray<string> {
  const keyed = groups.flatMap((group) =>
    group.items.flatMap((entry) =>
      entry.hotkey === undefined
        ? []
        : [
            {
              group: group.value,
              label: entry.label,
              key: hotkeyText(entry.hotkey),
            },
          ]
    )
  );

  return keyed.flatMap((entry, index) =>
    keyed.slice(index + 1).flatMap((other) => {
      if (entry.key === other.key && entry.group === other.group) {
        return [
          `${entry.key}: "${entry.label}" and "${other.label}" in ${entry.group}`,
        ];
      }

      const [short, long] =
        entry.key.length < other.key.length ? [entry, other] : [other, entry];

      if (long.key.startsWith(`${short.key} `)) {
        return [
          `${short.key} ("${short.label}") starts ${long.key} ("${long.label}")`,
        ];
      }

      return [];
    })
  );
}

function withoutShadowedHotkeys(
  groups: ReadonlyArray<CommandMenuEntryGroup>
): ReadonlyArray<CommandMenuEntryGroup> {
  const taken = new Set<string>();

  return groups.map((group) => ({
    value: group.value,
    items: group.items.map((entry) => {
      if (entry.hotkey === undefined) {
        return entry;
      }

      const key = hotkeyText(entry.hotkey);

      if (taken.has(key)) {
        return { ...entry, hotkey: undefined };
      }

      taken.add(key);

      return entry;
    }),
  }));
}

export function useActionEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const pages = useWorkspacePages();
  const viewer = useActionViewer();
  const runAction = useRunAction();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const scopes = useAtomValue(actionScopesAtom);

  const onScreen = scopes.toReversed().map((scope) => ({
    value: scope.title,
    items: toEntries(scope.title, scope.actions, viewer, runAction),
  }));

  const goTo: ReadonlyArray<CommandMenuEntry> = pages.map((page) => ({
    id: `go-to:${page.to}`,
    label: `Go to ${page.label}`,
    searchText: `Go to ${page.label}`,
    icon: <page.icon />,
    hotkey: page.hotkey,
    run: () => {
      void navigate({ to: page.to });
    },
  }));

  const create = toEntries("Create", createActions, viewer, runAction);

  const groups = [
    ...onScreen,
    { value: "Go to", items: goTo },
    { value: "Create", items: create },
  ].filter((group) => group.items.length > 0);

  const clashes = import.meta.env.DEV
    ? findHotkeyClashes(groups).join("\n")
    : "";

  useEffect(() => {
    if (clashes !== "") {
      console.warn(`[actions] Shortcuts that cannot all work:\n${clashes}`);
    }
  }, [clashes]);

  return withoutShadowedHotkeys(groups);
}
