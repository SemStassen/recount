import { useAtomValue } from "@effect/atom-react";

import { useActionRunner } from "#action/action-runner.tsx";
import { onScreenActionsAtom } from "#action/on-screen-actions.ts";

import { commandMenuCatalogue } from "./command-menu-catalogue.ts";
import type { CommandMenuEntryGroup } from "./command-menu-entry.tsx";
import { composeCommandMenuGroups } from "./compose-command-menu-groups.ts";
import { useNavigationEntries } from "./use-navigation-entries.tsx";
import { useSwitchWorkspaceEntry } from "./use-switch-workspace-entry.tsx";

export function useCommandMenuGroups(): ReadonlyArray<CommandMenuEntryGroup> {
  const actionRunner = useActionRunner();
  const onScreenActions = useAtomValue(onScreenActionsAtom);
  const navigationEntries = useNavigationEntries();
  const switchWorkspaceEntry = useSwitchWorkspaceEntry();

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
