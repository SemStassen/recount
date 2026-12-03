import { useAtomValue } from "@effect/atom-react";
import {
  CommandMenu as CommandMenuRoot,
  CommandMenuCollection,
  CommandMenuContent,
  CommandMenuEmpty,
  CommandMenuGroup,
  CommandMenuGroupLabel,
  CommandMenuInput,
  CommandMenuItem,
  CommandMenuItemDetail,
  CommandMenuItemIcon,
  CommandMenuItemLabel,
  CommandMenuList,
} from "@recount/ui/command-menu";
import {
  HotkeysProvider,
  useHotkey,
  useHotkeys,
} from "@tanstack/react-hotkeys";
import { useState } from "react";

import { useActionRunner } from "#action/action-runner.tsx";
import { registeredActionsAtom } from "#action/registered-actions.ts";
import { ShortcutKeys } from "#components/shortcut-keys.tsx";
import { hotkeys } from "#lib/hotkeys.ts";

import { commandMenuCatalogue } from "./command-menu-catalogue.ts";
import { resolveActiveSubmenu } from "./command-menu-entry.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entry.tsx";
import { composeCommandMenuGroups } from "./compose-command-menu-groups.ts";
import { useNavigationEntries } from "./use-navigation-entries.tsx";
import { useRecordSearchGroups } from "./use-record-search-groups.tsx";
import { useSwitchWorkspaceEntry } from "./use-switch-workspace-entry.tsx";

type CommandMenuState =
  | { readonly status: "closed" }
  | { readonly status: "open"; readonly submenuPath: ReadonlyArray<string> };

function toHotkeys(
  groups: ReadonlyArray<CommandMenuEntryGroup>,
  openSubmenu: (submenuId: string) => void
) {
  return groups.flatMap((group) =>
    group.items.flatMap((entry) => {
      if (entry.hotkey === undefined) {
        return [];
      }

      return [
        {
          hotkey: entry.hotkey,
          callback: () => {
            if (entry.kind === "submenu") {
              openSubmenu(entry.submenu.id);
            } else {
              entry.run();
            }
          },
          options: { ignoreInputs: true, meta: { name: entry.label } },
        },
      ];
    })
  );
}

interface CommandMenuSearchProps {
  groups: ReadonlyArray<CommandMenuEntryGroup>;
  submenuPath: ReadonlyArray<string>;
  openSubmenu: (submenuId: string) => void;
  closeSubmenu: () => void;
  close: () => void;
}

function CommandMenuSearch({
  groups,
  submenuPath,
  openSubmenu,
  closeSubmenu,
  close,
}: CommandMenuSearchProps) {
  useHotkey(hotkeys.commandMenu, (event) => {
    if (event.repeat) {
      return;
    }

    close();
  });

  const [query, setQuery] = useState("");
  const recordSearchGroups = useRecordSearchGroups();

  const activeSubmenu = resolveActiveSubmenu(groups, submenuPath);

  const rootGroups =
    query.trim() === "" ? groups : [...groups, ...recordSearchGroups];

  const visibleGroups =
    activeSubmenu === undefined ? rootGroups : activeSubmenu.groups;

  return (
    <CommandMenuContent
      label={activeSubmenu?.title ?? "Command menu"}
      items={visibleGroups}
      value={query}
      onValueChange={(nextQuery, details) => {
        if (details.reason !== "item-press") {
          setQuery(nextQuery);
        }
      }}
      itemToStringValue={(entry: CommandMenuEntry) => entry.searchText}
    >
      <CommandMenuInput
        aria-label={activeSubmenu?.title ?? "Search actions"}
        placeholder={activeSubmenu?.placeholder ?? "Type a command or search…"}
        onKeyDown={(event) => {
          if (
            activeSubmenu !== undefined &&
            event.key === "Backspace" &&
            query === ""
          ) {
            event.preventDefault();
            closeSubmenu();
          }
        }}
      />
      <CommandMenuEmpty>No results</CommandMenuEmpty>
      <CommandMenuList>
        {(group: CommandMenuEntryGroup) => (
          <CommandMenuGroup key={group.id} items={group.items}>
            <CommandMenuGroupLabel>{group.label}</CommandMenuGroupLabel>
            <CommandMenuCollection>
              {(entry: CommandMenuEntry) => (
                <CommandMenuItem
                  key={entry.id}
                  value={entry}
                  onClick={() => {
                    if (entry.kind === "submenu") {
                      openSubmenu(entry.submenu.id);
                      setQuery("");
                    } else {
                      close();
                      entry.run();
                    }
                  }}
                >
                  <CommandMenuItemIcon>{entry.icon}</CommandMenuItemIcon>
                  <CommandMenuItemLabel>{entry.label}</CommandMenuItemLabel>
                  {entry.detail !== undefined && (
                    <CommandMenuItemDetail>
                      {entry.detail}
                    </CommandMenuItemDetail>
                  )}
                  {entry.hotkey !== undefined && (
                    <ShortcutKeys hotkey={entry.hotkey} variant="outline" />
                  )}
                </CommandMenuItem>
              )}
            </CommandMenuCollection>
          </CommandMenuGroup>
        )}
      </CommandMenuList>
    </CommandMenuContent>
  );
}

export function CommandMenu() {
  const [state, setState] = useState<CommandMenuState>({ status: "closed" });

  const groups = composeCommandMenuGroups({
    registeredActions: useAtomValue(registeredActionsAtom),
    catalogue: commandMenuCatalogue,
    leadingEntries: {
      navigation: useNavigationEntries(),
      workspace: [useSwitchWorkspaceEntry()],
    },
    actionRunner: useActionRunner(),
  });

  const close = () => {
    setState({ status: "closed" });
  };

  useHotkey(hotkeys.commandMenu, (event) => {
    if (event.repeat) {
      return;
    }

    setState({ status: "open", submenuPath: [] });
  });

  useHotkeys(
    toHotkeys(groups, (submenuId) => {
      setState({ status: "open", submenuPath: [submenuId] });
    })
  );

  return (
    <CommandMenuRoot
      open={state.status === "open"}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          close();
        }
      }}
    >
      {state.status === "open" && (
        <HotkeysProvider scope="command-menu" exclusive={true}>
          <CommandMenuSearch
            groups={groups}
            submenuPath={state.submenuPath}
            openSubmenu={(submenuId) => {
              setState({
                status: "open",
                submenuPath: [...state.submenuPath, submenuId],
              });
            }}
            closeSubmenu={() => {
              setState({
                status: "open",
                submenuPath: state.submenuPath.slice(0, -1),
              });
            }}
            close={close}
          />
        </HotkeysProvider>
      )}
    </CommandMenuRoot>
  );
}
