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

import { useWorkspaceActions } from "./use-workspace-actions.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./use-workspace-actions.tsx";

/** ⌘K opens it. It also owns the shortcuts of the actions it lists. */
export function CommandMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const { actions, records } = useWorkspaceActions();

  useHotkey("Mod+K", () => {
    setIsOpen((wasOpen) => !wasOpen);
  });

  useHotkeys(
    actions.flatMap((group) =>
      group.items.flatMap((action) => {
        if (action.hotkey === undefined) {
          return [];
        }

        return [
          {
            hotkey: action.hotkey,
            callback: action.run,
            // A shortcut with a modifier, such as Mod+Backspace, also edits text, so fields keep it.
            options: { ignoreInputs: true, meta: { name: action.label } },
          },
        ];
      })
    )
  );

  let groups: ReadonlyArray<CommandMenuEntryGroup> = actions;

  if (query.trim() !== "") {
    groups = [...actions, ...records];
  }

  function onOpenChange(isNowOpen: boolean) {
    setIsOpen(isNowOpen);

    if (!isNowOpen) {
      setQuery("");
    }
  }

  return (
    <CommandMenuRoot open={isOpen} onOpenChange={onOpenChange}>
      <CommandMenuContent
        label="Command menu"
        items={groups}
        value={query}
        onValueChange={setQuery}
        itemToStringValue={(action: CommandMenuEntry) => action.label}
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
                {(action: CommandMenuEntry) => (
                  <CommandMenuItem
                    key={action.id}
                    value={action}
                    onClick={() => {
                      onOpenChange(false);
                      action.run();
                    }}
                  >
                    <CommandMenuItemIcon>{action.icon}</CommandMenuItemIcon>
                    <CommandMenuItemLabel>{action.label}</CommandMenuItemLabel>
                    {action.detail !== undefined && (
                      <CommandMenuItemDetail>
                        {action.detail}
                      </CommandMenuItemDetail>
                    )}
                    {action.hotkey !== undefined && (
                      <ActionShortcut hotkey={action.hotkey} />
                    )}
                  </CommandMenuItem>
                )}
              </CommandMenuCollection>
            </CommandMenuGroup>
          )}
        </CommandMenuList>
      </CommandMenuContent>
    </CommandMenuRoot>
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
