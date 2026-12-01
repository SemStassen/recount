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
  CommandMenuPageBadge,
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

import { workingActionKeysAtom } from "#action/action-runs.ts";

import { useActionEntries } from "./use-action-entries.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuPage,
} from "./use-action-entries.tsx";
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
  initialPage?: CommandMenuPage | undefined;
  close: () => void;
}

function CommandMenuSearch({
  actions,
  initialPage,
  close,
}: CommandMenuSearchProps) {
  const [query, setQuery] = useState("");

  const [pages, setPages] = useState<ReadonlyArray<CommandMenuPage>>(() =>
    initialPage === undefined ? [] : [initialPage]
  );

  const workingActionKeys = useAtomValue(workingActionKeysAtom);
  const records = useRecordEntries();

  const activePage = pages.at(-1);

  const pushPage = (page: CommandMenuPage) => {
    setPages((current) => [...current, page]);
    setQuery("");
  };

  const popPage = () => {
    setPages((current) => current.slice(0, -1));
    setQuery("");
  };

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
            if (activePage === undefined) {
              return;
            }

            if (event.key === "Backspace" && query === "") {
              event.preventDefault();
              popPage();
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              popPage();
            }
          }}
        >
          {activePage !== undefined && (
            <CommandMenuPageBadge onClick={popPage}>
              {activePage.title}
            </CommandMenuPageBadge>
          )}
        </CommandMenuInput>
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
                      workingActionKeys.has(entry.runKey)
                    }
                    onClick={() => {
                      if (entry.kind === "page") {
                        pushPage(entry.page);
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
  const [initialPage, setInitialPage] = useState<CommandMenuPage | undefined>();
  const actions = useActionEntries();

  const close = () => {
    setIsOpen(false);
    setInitialPage(undefined);
  };

  useHotkey("Mod+K", () => {
    setInitialPage(undefined);
    setIsOpen(true);
  });

  useHotkeys(
    toHotkeys(actions, (page) => {
      setInitialPage(page);
      setIsOpen(true);
    })
  );

  return (
    <CommandMenuRoot
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setIsOpen(true);
        } else {
          close();
        }
      }}
    >
      {isOpen && (
        <CommandMenuSearch
          actions={actions}
          initialPage={initialPage}
          close={close}
        />
      )}
    </CommandMenuRoot>
  );
}
