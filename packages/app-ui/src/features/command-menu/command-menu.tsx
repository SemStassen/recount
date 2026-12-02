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

import { ActionShortcut } from "#action/action-shortcut.tsx";
import { hotkeys } from "#action/hotkeys.ts";

import { useCommandMenuEntries } from "./use-command-menu-entries.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuPage,
} from "./use-command-menu-entries.tsx";
import { useRecordEntries } from "./use-record-entries.tsx";

type CommandMenuState =
  | { readonly status: "closed" }
  | { readonly status: "open"; readonly pageIds: ReadonlyArray<string> };

function resolveActivePage(
  groups: ReadonlyArray<CommandMenuEntryGroup>,
  pageIds: ReadonlyArray<string>
): CommandMenuPage | undefined {
  let currentGroups = groups;
  let activePage: CommandMenuPage | undefined;

  for (const pageId of pageIds) {
    const match = currentGroups
      .flatMap((group) => group.items)
      .find(
        (
          entry
        ): entry is Extract<CommandMenuEntry, { readonly kind: "page" }> =>
          entry.kind === "page" && entry.page.id === pageId
      );

    if (match === undefined) {
      return activePage;
    }

    activePage = match.page;
    currentGroups = match.page.groups;
  }

  return activePage;
}

function toHotkeys(
  groups: ReadonlyArray<CommandMenuEntryGroup>,
  openPage: (pageId: string) => void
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
              openPage(entry.page.id);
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
  pageIds: ReadonlyArray<string>;
  pushPage: (pageId: string) => void;
  popPage: () => void;
  close: () => void;
}

function CommandMenuSearch({
  actions,
  pageIds,
  pushPage,
  popPage,
  close,
}: CommandMenuSearchProps) {
  const [query, setQuery] = useState("");
  const records = useRecordEntries();

  const activePage = resolveActivePage(actions, pageIds);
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
                    onClick={() => {
                      if (entry.kind === "page") {
                        pushPage(entry.page.id);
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
  const [state, setState] = useState<CommandMenuState>({ status: "closed" });

  const actions = useCommandMenuEntries();

  const close = () => {
    setState({ status: "closed" });
  };

  useHotkey(hotkeys.commandMenu, () => {
    setState({ status: "open", pageIds: [] });
  });

  useHotkeys(
    toHotkeys(actions, (pageId) => {
      setState({ status: "open", pageIds: [pageId] });
    })
  );

  return (
    <CommandMenuRoot
      open={state.status === "open"}
      onOpenChange={(nextOpen) => {
        setState(
          nextOpen ? { status: "open", pageIds: [] } : { status: "closed" }
        );
      }}
    >
      {state.status === "open" && (
        <CommandMenuSearch
          actions={actions}
          pageIds={state.pageIds}
          pushPage={(pageId) => {
            setState((current) =>
              current.status === "open"
                ? { status: "open", pageIds: [...current.pageIds, pageId] }
                : current
            );
          }}
          popPage={() => {
            setState((current) =>
              current.status === "open"
                ? { status: "open", pageIds: current.pageIds.slice(0, -1) }
                : current
            );
          }}
          close={close}
        />
      )}
    </CommandMenuRoot>
  );
}
