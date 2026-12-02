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

import { ShortcutKeys } from "#components/shortcut-keys.tsx";
import { hotkeys } from "#lib/hotkeys.ts";

import { resolveActiveSubmenu } from "./command-menu-entry.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entry.tsx";
import { useCommandMenuGroups } from "./use-command-menu-groups.tsx";
import { useRecordGroups } from "./use-record-groups.tsx";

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

interface CommandMenuCloseHotkeyProps {
  close: () => void;
}

function CommandMenuCloseHotkey({ close }: CommandMenuCloseHotkeyProps) {
  useHotkey(hotkeys.commandMenu, close);

  return null;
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
  const [query, setQuery] = useState("");
  const recordGroups = useRecordGroups();

  const activeSubmenu = resolveActiveSubmenu(groups, submenuPath);

  const rootGroups =
    query.trim() === "" ? groups : [...groups, ...recordGroups];

  const visibleGroups =
    activeSubmenu === undefined ? rootGroups : activeSubmenu.groups;

  return (
    <HotkeysProvider scope="command-menu" exclusive={true}>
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
        <CommandMenuCloseHotkey close={close} />
        <CommandMenuInput
          aria-label={activeSubmenu?.title ?? "Search actions"}
          placeholder={
            activeSubmenu?.placeholder ?? "Type a command or search…"
          }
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
    </HotkeysProvider>
  );
}

export function CommandMenu() {
  const [state, setState] = useState<CommandMenuState>({ status: "closed" });

  const groups = useCommandMenuGroups();

  const close = () => {
    setState({ status: "closed" });
  };

  useHotkey(hotkeys.commandMenu, () => {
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
      onOpenChange={(nextOpen) => {
        setState(
          nextOpen ? { status: "open", submenuPath: [] } : { status: "closed" }
        );
      }}
    >
      {state.status === "open" && (
        <CommandMenuSearch
          groups={groups}
          submenuPath={state.submenuPath}
          openSubmenu={(submenuId) => {
            setState((current) =>
              current.status === "open"
                ? {
                    status: "open",
                    submenuPath: [...current.submenuPath, submenuId],
                  }
                : current
            );
          }}
          closeSubmenu={() => {
            setState((current) =>
              current.status === "open"
                ? {
                    status: "open",
                    submenuPath: current.submenuPath.slice(0, -1),
                  }
                : current
            );
          }}
          close={close}
        />
      )}
    </CommandMenuRoot>
  );
}
