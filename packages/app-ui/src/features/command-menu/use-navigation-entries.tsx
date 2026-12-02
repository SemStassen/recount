import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";

import { useSettingsPages, useWorkspacePages } from "#hooks/use-app-pages.ts";
import type { SettingsPage } from "#hooks/use-app-pages.ts";
import { goToWorkspacePageLabel } from "#lib/go-to-workspace-page-label.ts";

import type { CommandMenuEntry } from "./command-menu-entry.tsx";

const goToSettingsPageLabel = (page: SettingsPage) =>
  `Go to ${page.labelOutsideSettings ?? page.label} settings`;

export function useNavigationEntries(): ReadonlyArray<CommandMenuEntry> {
  const workspacePages = useWorkspacePages();
  const settingsPages = useSettingsPages();
  const navigate = useNavigate({ from: "/$workspaceSlug" });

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
    ...settingsPages.map((page): CommandMenuEntry => {
      const label = goToSettingsPageLabel(page);

      return {
        kind: "run",
        id: `navigation:${page.to}`,
        label,
        searchText: `${label} ${page.group} Navigation`,
        icon: <Icons.Settings />,
        run: () => {
          void navigate({ to: page.to });
        },
      };
    }),
  ];
}
