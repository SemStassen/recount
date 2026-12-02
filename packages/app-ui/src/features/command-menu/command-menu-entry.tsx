import type { Hotkey } from "@tanstack/react-hotkeys";
import type { ReactNode } from "react";

import type { ActionRunner } from "#action/action-runner.tsx";
import type { Action } from "#action/action.ts";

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
  readonly items: ReadonlyArray<CommandMenuEntry>;
}

export function toActionEntries(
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

export function toActionGroup(
  id: string,
  label: string,
  actions: ReadonlyArray<Action<undefined>>,
  actionRunner: ActionRunner
): CommandMenuEntryGroup {
  return {
    id,
    label,
    items: toActionEntries(id, label, actions, actionRunner),
  };
}
