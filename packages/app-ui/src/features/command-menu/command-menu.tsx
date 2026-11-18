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
  CommandMenuShortcut,
} from "@recount/ui/command-menu";
import {
  useFormatForDisplay,
  useHotkey,
  useHotkeys,
} from "@tanstack/react-hotkeys";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { useState } from "react";

import { useActionEntries, useRecordEntries } from "./command-menu-entries.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entries.tsx";

/** ⌘K opens it. It also owns the shortcuts of the actions it lists. */
export function CommandMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const actions = useActionEntries();

  useHotkey("Mod+K", () => {
    setIsOpen((wasOpen) => !wasOpen);
  });

  useHotkeys(toHotkeys(actions));

  return (
    <CommandMenuRoot open={isOpen} onOpenChange={setIsOpen}>
      {isOpen && (
        <CommandMenuSearch
          actions={actions}
          close={() => {
            setIsOpen(false);
          }}
        />
      )}
    </CommandMenuRoot>
  );
}

/**
 * One shortcut per key. Groups come innermost scope first, so a page's action wins over the same
 * key on its row.
 */
function toHotkeys(groups: ReadonlyArray<CommandMenuEntryGroup>) {
  const taken = new Set<string>();

  return groups.flatMap((group) =>
    group.items.flatMap((entry) => {
      if (entry.hotkey === undefined) {
        return [];
      }

      const key = [entry.hotkey].flat().join(" ");

      if (taken.has(key)) {
        return [];
      }

      taken.add(key);

      return [
        {
          hotkey: entry.hotkey,
          callback: () => {
            entry.run("hotkey");
          },
          // A shortcut with a modifier, such as Mod+Backspace, also edits text, so fields keep it.
          options: { ignoreInputs: true, meta: { name: entry.label } },
        },
      ];
    })
  );
}

interface CommandMenuSearchProps {
  actions: ReadonlyArray<CommandMenuEntryGroup>;
  close: () => void;
}

/** Mounted only while open, so records load on the first ⌘K, not on every page. */
function CommandMenuSearch({ actions, close }: CommandMenuSearchProps) {
  const [query, setQuery] = useState("");
  const records = useRecordEntries();

  let groups = actions;

  if (query.trim() !== "") {
    groups = [...actions, ...records];
  }

  return (
    <CommandMenuContent
      label="Command menu"
      items={groups}
      value={query}
      onValueChange={setQuery}
      itemToStringValue={(entry: CommandMenuEntry) => entry.searchText}
    >
      <CommandMenuInput
        aria-label="Search actions"
        placeholder="Type a command or search…"
      />
      <CommandMenuEmpty>No results</CommandMenuEmpty>
      <CommandMenuList>
        {(group: CommandMenuEntryGroup) => (
          <CommandMenuGroup key={group.value} items={group.items}>
            <CommandMenuGroupLabel>{group.value}</CommandMenuGroupLabel>
            <CommandMenuCollection>
              {(entry: CommandMenuEntry) => (
                <CommandMenuItem
                  key={entry.id}
                  value={entry}
                  onClick={() => {
                    close();
                    entry.run("command-menu");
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
                    <ActionShortcut hotkey={entry.hotkey} />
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

interface ActionShortcutProps {
  hotkey: Hotkey;
}

function ActionShortcut({ hotkey }: ActionShortcutProps) {
  const formatForDisplay = useFormatForDisplay();

  return (
    <CommandMenuShortcut
      label={formatForDisplay(hotkey)}
      keys={formatForDisplay([hotkey].flat(), { parts: true }).flat()}
    />
  );
}
