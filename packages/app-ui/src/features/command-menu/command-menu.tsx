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

import { pendingActionKeysAtom } from "#action/action-runs.ts";
import { ActionShortcut } from "#action/action-shortcut.tsx";
import { hotkeys } from "#action/hotkeys.ts";

import { useCommandMenuEntries } from "./use-command-menu-entries.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuPage,
} from "./use-command-menu-entries.tsx";
import { useRecordEntries } from "./use-record-entries.tsx";

function toHotkeys(
  groups: ReadonlyArray<CommandMenuEntryGroup>,
  openPage: (page: CommandMenuPage) => void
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
            if (entry.kind === "page") {
              openPage(entry.page);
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
  actions: ReadonlyArray<CommandMenuEntryGroup>;
  pages: ReadonlyArray<CommandMenuPage>;
  pushPage: (page: CommandMenuPage) => void;
  popPage: () => void;
  close: () => void;
}

function CommandMenuSearch({
  actions,
  pages,
  pushPage,
  popPage,
  close,
}: CommandMenuSearchProps) {
  const [query, setQuery] = useState("");
  const pendingActionKeys = useAtomValue(pendingActionKeysAtom);
  const records = useRecordEntries();

  const activePage = pages.at(-1);
  const rootGroups = query.trim() === "" ? actions : [...actions, ...records];
  const groups = activePage === undefined ? rootGroups : activePage.groups;

  return (
    <HotkeysProvider scope="command-menu" exclusive={true}>
      <CommandMenuContent
        label={activePage?.title ?? "Command menu"}
        items={groups}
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
          aria-label={activePage?.title ?? "Search actions"}
          placeholder={activePage?.placeholder ?? "Type a command or search…"}
          onKeyDown={(event) => {
            if (
              activePage !== undefined &&
              event.key === "Backspace" &&
              query === ""
            ) {
              event.preventDefault();
              popPage();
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
                    disabled={
                      entry.kind === "action" &&
                      entry.runKey !== undefined &&
                      pendingActionKeys.has(entry.runKey)
                    }
                    onClick={() => {
                      if (entry.kind === "page") {
                        pushPage(entry.page);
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
                      <ActionShortcut
                        hotkey={entry.hotkey}
                        variant="command-menu"
                      />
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
  // null = closed, [] = root menu, [...pages] = nested page stack.
  const [pages, setPages] = useState<ReadonlyArray<CommandMenuPage> | null>(
    null
  );

  const actions = useCommandMenuEntries();

  const close = () => {
    setPages(null);
  };

  useHotkey(hotkeys.commandMenu, () => {
    setPages([]);
  });

  useHotkeys(
    toHotkeys(actions, (page) => {
      setPages([page]);
    })
  );

  return (
    <CommandMenuRoot
      open={pages !== null}
      onOpenChange={(nextOpen) => {
        setPages(nextOpen ? [] : null);
      }}
    >
      {pages !== null && (
        <CommandMenuSearch
          actions={actions}
          pages={pages}
          pushPage={(page) => {
            setPages((current) => [...(current ?? []), page]);
          }}
          popPage={() => {
            setPages((current) => (current ?? []).slice(0, -1));
          }}
          close={close}
        />
      )}
    </CommandMenuRoot>
  );
}
