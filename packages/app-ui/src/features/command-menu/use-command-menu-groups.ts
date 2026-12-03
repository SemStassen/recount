import { useAtomValue } from "@effect/atom-react";

import { useActionRunner } from "#action/action-runner.tsx";
import { registeredActionsAtom } from "#action/registered-actions.ts";

import { commandMenuCatalogue } from "./command-menu-catalogue.ts";
import type { CommandMenuEntryGroup } from "./command-menu-entry.tsx";
import { composeCommandMenuGroups } from "./compose-command-menu-groups.ts";
import { useNavigationEntries } from "./use-navigation-entries.tsx";
import { useSwitchWorkspaceEntry } from "./use-switch-workspace-entry.tsx";

export function useCommandMenuGroups(): ReadonlyArray<CommandMenuEntryGroup> {
  const actionRunner = useActionRunner();
  const registeredActions = useAtomValue(registeredActionsAtom);
  const navigationEntries = useNavigationEntries();
  const switchWorkspaceEntry = useSwitchWorkspaceEntry();

  return composeCommandMenuGroups({
    registeredActions,
    catalogue: commandMenuCatalogue,
    leadingEntries: {
      navigation: navigationEntries,
      workspace: [switchWorkspaceEntry],
    },
    actionRunner,
  });
}
