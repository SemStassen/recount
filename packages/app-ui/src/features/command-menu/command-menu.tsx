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
  CommandMenuShortcut,
  CommandMenuShortcutSeparator,
} from "@recount/ui/command-menu";
import { Kbd, KbdGroup } from "@recount/ui/kbd";
import {
  HotkeysProvider,
  useFormatForDisplay,
  useHotkey,
  useHotkeys,
} from "@tanstack/react-hotkeys";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Fragment, useState } from "react";

import { workingRunKeysAtom } from "#atoms/action-run.ts";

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

  const steps = formatForDisplay([hotkey].flat(), { parts: true });

  return (
    <CommandMenuShortcut
      aria-label={formatForDisplay(hotkey, { sequenceSeparator: " then " })}
    >
      {steps.map((keys, step) => (
        // oxlint-disable-next-line react/no-array-index-key -- A shortcut's steps are fixed and can repeat, such as G then G; position is their identity.
        <Fragment key={step}>
          {step > 0 && (
            <CommandMenuShortcutSeparator>then</CommandMenuShortcutSeparator>
          )}
          <KbdGroup aria-hidden={true}>
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        </Fragment>
      ))}
    </CommandMenuShortcut>
  );
}

interface CommandMenuCloseHotkeyProps {
  close: () => void;
}

function CommandMenuCloseHotkey({ close }: CommandMenuCloseHotkeyProps) {
  useHotkey("Mod+K", close);

  return null;
}

interface CommandMenuSearchProps {
  actions: ReadonlyArray<CommandMenuEntryGroup>;
  close: () => void;
}

function CommandMenuSearch({ actions, close }: CommandMenuSearchProps) {
  const [query, setQuery] = useState("");
  const workingRunKeys = useAtomValue(workingRunKeysAtom);
  const records = useRecordEntries();

  let groups = actions;

  if (query.trim() !== "") {
    groups = [...actions, ...records];
  }

  return (
    <HotkeysProvider scope="command-menu" exclusive={true}>
      <CommandMenuContent
        label="Command menu"
        items={groups}
        value={query}
        onValueChange={setQuery}
        itemToStringValue={(entry: CommandMenuEntry) => entry.searchText}
      >
        <CommandMenuCloseHotkey close={close} />
        <CommandMenuInput
          aria-label="Search actions"
          placeholder="Type a command or search…"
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
                      entry.runKey !== undefined &&
                      workingRunKeys.has(entry.runKey)
                    }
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
    </HotkeysProvider>
  );
}

export function CommandMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const actions = useActionEntries();

  useHotkey("Mod+K", () => {
    setIsOpen(true);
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
