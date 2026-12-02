import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";

import { useSettingsPages, useWorkspacePages } from "#hooks/use-app-pages.ts";
import { goToWorkspacePageLabel } from "#lib/go-to-workspace-page-label.ts";

import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuSubmenu,
} from "./command-menu-entry.tsx";

export function useNavigationEntries(): ReadonlyArray<CommandMenuEntry> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const navigate = useNavigate({ from: "/$workspaceSlug" });

  const settingsSubmenuGroups: ReadonlyArray<CommandMenuEntryGroup> = (
    ["Account", "Workspace"] as const
  ).flatMap((group) => {
    const items = settingsPages.flatMap(
      (page): ReadonlyArray<CommandMenuEntry> =>
        page.group === group
          ? [
              {
                kind: "run",
                id: `settings:${page.to}`,
                label: page.label,
                searchText: `${page.label} ${group}`,
                icon: <Icons.Settings />,
                run: () => {
                  void navigate({ to: page.to });
                },
              },
            ]
          : []
    );

    return items.length > 0
      ? [{ id: `settings:${group.toLowerCase()}`, label: group, items }]
      : [];
  });

  const settingsSubmenu: CommandMenuSubmenu = {
    id: "settings",
    title: "Settings",
    placeholder: "Open settings…",
    groups: settingsSubmenuGroups,
  };

  return [
    ...workspacePages.map((page): CommandMenuEntry => {
      const label = goToWorkspacePageLabel(page);

      return {
        kind: "run",
        id: `navigation:${page.to}`,
        label,
        searchText: `${label} Navigation`,
        icon: <page.icon />,
        hotkey: page.hotkey,
        run: () => {
          void navigate({ to: page.to });
        },
      };
    }),
    {
      kind: "run",
      id: "navigation:/$workspaceSlug/settings",
      label: "Go to Settings",
      searchText: "Go to Settings Navigation",
      icon: <Icons.Settings />,
      run: () => {
        void navigate({ to: "/$workspaceSlug/settings" });
      },
    },
    ...(settingsSubmenuGroups.length === 0
      ? []
      : [
          {
            kind: "submenu" as const,
            id: "navigation:open-settings",
            label: "Open settings",
            searchText: "Open settings Navigation",
            icon: <Icons.Settings />,
            submenu: settingsSubmenu,
          },
        ]),
  ];
}
