import type { Hotkey } from "@tanstack/react-hotkeys";
import type { ReactNode } from "react";

import type { ActionRunner } from "#action/action-runner.tsx";
import { toActionListItems } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import type { ActionSectionItem } from "#action/registered-actions.ts";

interface CommandMenuEntryBase {
  readonly id: string;
  readonly label: string;
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly detail?: string | undefined;
}

export interface CommandMenuSubmenu {
  readonly id: string;
  readonly title: string;
  readonly placeholder: string;
  readonly groups: ReadonlyArray<CommandMenuEntryGroup>;
}

export type CommandMenuEntry =
  | (CommandMenuEntryBase & {
      readonly kind: "run";
      readonly run: () => void;
    })
  | (CommandMenuEntryBase & {
      readonly kind: "submenu";
      readonly submenu: CommandMenuSubmenu;
    });

export interface CommandMenuEntryGroup {
  readonly id: string;
  readonly label: string;
  readonly items: ReadonlyArray<CommandMenuEntry>;
}

export function toActionEntries(
  groupId: string,
  groupLabel: string,
  actions: ReadonlyArray<Action<undefined>>,
  actionRunner: ActionRunner
): ReadonlyArray<CommandMenuEntry> {
  return toActionListItems(actions).flatMap(
    ({ key, action }): ReadonlyArray<CommandMenuEntry> => {
      if (!actionRunner.isAvailable(action, undefined)) {
        return [];
      }

      const label = action.label(undefined).full;

      return [
        {
          kind: "run",
          id: `${groupId}:${key}`,
          label,
          searchText: `${label} ${groupLabel}`,
          icon: <action.icon />,
          hotkey: action.hotkey,
          run: () => {
            actionRunner.run(action, undefined);
          },
        },
      ];
    }
  );
}

export function toSectionItemEntries(
  groupId: string,
  groupLabel: string,
  items: ReadonlyArray<ActionSectionItem>,
  actionRunner: ActionRunner
): ReadonlyArray<CommandMenuEntry> {
  return items.flatMap((item, position): ReadonlyArray<CommandMenuEntry> => {
    const id = `${groupId}:${position}`;

    if (!("kind" in item)) {
      return toActionEntries(id, groupLabel, [item], actionRunner);
    }

    const entries = toActionEntries(id, item.title, item.actions, actionRunner);

    if (entries.length === 0) {
      return [];
    }

    return [
      {
        kind: "submenu",
        id: `${id}:submenu:${item.id}`,
        label: item.title,
        searchText: `${item.title} ${groupLabel}`,
        icon: <item.icon />,
        submenu: {
          id: item.id,
          title: item.title,
          placeholder: `${item.title}…`,
          groups: [{ id, label: item.title, items: entries }],
        },
      },
    ];
  });
}

export function resolveActiveSubmenu(
  groups: ReadonlyArray<CommandMenuEntryGroup>,
  submenuPath: ReadonlyArray<string>
): CommandMenuSubmenu | undefined {
  let currentGroups = groups;
  let activeSubmenu: CommandMenuSubmenu | undefined;

  for (const submenuId of submenuPath) {
    const match = currentGroups
      .flatMap((group) => group.items)
      .flatMap((entry) =>
        entry.kind === "submenu" && entry.submenu.id === submenuId
          ? [entry.submenu]
          : []
      )
      .at(0);

    if (match === undefined) {
      return activeSubmenu;
    }

    activeSubmenu = match;
    currentGroups = match.groups;
  }

  return activeSubmenu;
}
