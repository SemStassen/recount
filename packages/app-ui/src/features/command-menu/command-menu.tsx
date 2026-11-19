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

import { useActionEntries } from "./use-action-entries.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./use-action-entries.tsx";
import { useRecordEntries } from "./use-record-entries.tsx";

function toHotkeys(groups: ReadonlyArray<CommandMenuEntryGroup>) {
  return groups.flatMap((group) =>
    group.items.flatMap((entry) => {
      if (entry.hotkey === undefined) {
        return [];
      }

      return [
        {
          hotkey: entry.hotkey,
          callback: () => {
            entry.run();
          },
          // A shortcut with a modifier, such as Mod+Backspace, also edits text, so fields keep it.
          options: { ignoreInputs: true, meta: { name: entry.label } },
        },
      ];
    })
  );
}

interface ActionShortcutProps {
  hotkey: Hotkey;
}

function ActionShortcut({ hotkey }: ActionShortcutProps) {
  const formatForDisplay = useFormatForDisplay();

  return (
    <CommandMenuShortcut
      label={formatForDisplay(hotkey, { sequenceSeparator: " then " })}
      steps={formatForDisplay([hotkey].flat(), { parts: true })}
    />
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
                    entry.run();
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
