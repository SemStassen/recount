import { useNavigate } from "@tanstack/react-router";

import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { hotkeys } from "#lib/hotkeys.ts";

import type { CommandMenuEntry } from "./command-menu-entry.tsx";

export function useSwitchWorkspaceEntry(): CommandMenuEntry {
  const currentWorkspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const navigate = useNavigate({ from: "/$workspaceSlug" });

  return {
    kind: "submenu",
    id: "workspace:switch",
    label: "Switch workspace",
    searchText: `Switch workspace ${currentWorkspace.name}`,
    icon: (
      <AppAvatar
        imageUrl={currentWorkspace.logoUrl}
        name={currentWorkspace.name}
        shape="square"
        size="sm"
      />
    ),
    detail: currentWorkspace.name,
    hotkey: hotkeys.switchWorkspace,
    submenu: {
      id: "switch-workspace",
      title: "Switch workspace",
      placeholder: "Switch workspace…",
      groups: [
        {
          id: "workspaces",
          label: "Workspaces",
          items: workspaces.map((workspace) => ({
            kind: "run",
            id: `workspace:${workspace.id}`,
            label: workspace.name,
            searchText: `${workspace.name} ${workspace.slug}`,
            icon: (
              <AppAvatar
                imageUrl={workspace.logoUrl}
                name={workspace.name}
                shape="square"
                size="sm"
              />
            ),
            detail:
              workspace.id === currentWorkspace.id ? "Current" : undefined,
            run: () => {
              void navigate({
                to: "/$workspaceSlug",
                params: { workspaceSlug: workspace.slug },
              });
            },
          })),
        },
      ],
    },
  };
}
