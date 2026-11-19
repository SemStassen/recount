import { useAtomValue } from "@effect/atom-react";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useEffect } from "react";
import type { ReactNode } from "react";

import { createActivity } from "#features/activity/activity-actions.ts";
import { createClient } from "#features/client/client-actions.ts";
import { createProject } from "#features/project/project-actions.ts";
import { addSpend } from "#features/spend/spend-actions.ts";
import { useActionContext } from "#hooks/use-action-context.ts";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";
import { actionScopesAtom } from "#lib/action-scopes-atom.ts";
import { bindAction } from "#lib/action.ts";
import type { ActionContext, BoundAction } from "#lib/action.ts";

/** One thing a person can do from the command menu, and from its shortcut when it has one. */
export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  /** What a search matches: the label, plus the group for actions. */
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  /** Muted text after the label, such as "Archived". */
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
  // From the command menu, the dialog asks what the spend is for.
  bindAction(addSpend, null),
];

/** The available actions, as entries with ids unique within `group`. */
function toEntries(
  group: string,
  actions: ReadonlyArray<BoundAction>,
  context: ActionContext
): ReadonlyArray<CommandMenuEntry> {
  return actions.flatMap((action) => {
    if (!action.isAvailable(context)) {
      return [];
    }

    return [
      {
        id: `${group}:${action.id}`,
        label: action.label,
        searchText: `${action.label} ${group}`,
        icon: <action.icon />,
        hotkey: action.hotkey,
        run: () => {
          void action.run(context);
        },
      },
    ];
  });
}

const hotkeyText = (hotkey: Hotkey) => [hotkey].flat().join(" ");

/**
 * What the screen shows right now and shadowing cannot settle: one key twice in a group, or a key
 * that starts a longer shortcut and so swallows it.
 */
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

/**
 * One entry per key, the first: groups come newest scope first, so when two scopes list the same
 * key, the one registered last wins. A shadowed entry still runs from the menu, without printing a
 * key that would run something else.
 */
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

/**
 * The actions of the subjects on screen, newest first, then Go to and Create. Always mounted,
 * because their shortcuts work while the menu is closed.
 */
export function useActionEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const pages = useWorkspacePages();
  const context = useActionContext();
  const scopes = useAtomValue(actionScopesAtom);

  const onScreen = scopes.toReversed().map((scope) => ({
    value: scope.title,
    items: toEntries(scope.title, scope.actions, context),
  }));

  const goTo: ReadonlyArray<CommandMenuEntry> = pages.map((page) => ({
    id: `go-to:${page.to}`,
    label: `Go to ${page.label}`,
    searchText: `Go to ${page.label}`,
    icon: <page.icon />,
    hotkey: page.hotkey,
    run: () => {
      void context.navigate({ to: page.to });
    },
  }));

  const create = toEntries("Create", createActions, context);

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
