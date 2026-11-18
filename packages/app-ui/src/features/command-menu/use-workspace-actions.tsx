import { Icons } from "@recount/ui/icons";
import type { HotkeySequence } from "@tanstack/react-hotkeys";
import { getRouteApi } from "@tanstack/react-router";
import type { DateTime } from "effect";
import type { ReactNode } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { createActivityDialogHandle } from "#features/activities/create-activity-dialog.tsx";
import { createClientDialogHandle } from "#features/clients/create-client-dialog.tsx";
import { createProjectDialogHandle } from "#features/projects/create-project-dialog.tsx";
import { spendDialogHandle } from "#features/spend/spend-dialog.tsx";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

/** One thing a person can do from the command menu, and from its shortcut when it has one. */
export interface Action {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly hotkey?: HotkeySequence;
  /** Muted text after the label, such as "Archived". */
  readonly detail?: string | undefined;
  readonly run: () => void;
}

export interface ActionGroup {
  readonly value: string;
  readonly items: ReadonlyArray<Action>;
}

export interface WorkspaceActions {
  /** Shown before anything is typed. */
  readonly actions: ReadonlyArray<ActionGroup>;
  /** Shown once a search is typed: Projects, Clients and Activities by name. */
  readonly records: ReadonlyArray<ActionGroup>;
}

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

function archivedDetail(record: {
  readonly archivedAt: DateTime.Utc | null;
}): string | undefined {
  if (record.archivedAt === null) {
    return undefined;
  }

  return "Archived";
}

/** The actions for the whole Workspace. A role sees only what it may open or create. */
export function useWorkspaceActions(): WorkspaceActions {
  const navigate = workspaceRoute.useNavigate();
  const pages = useWorkspacePages();

  const canManageProjects = useWorkspacePermission("manageProjects");
  const canManageClients = useWorkspacePermission("manageClients");
  const canManageActivities = useWorkspacePermission("manageActivities");
  const canManageBilling = useWorkspacePermission("manageBilling");

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  const goTo: ReadonlyArray<Action> = pages.map((page) => ({
    id: `go-to:${page.to}`,
    label: `Go to ${page.label}`,
    icon: <page.icon />,
    hotkey: page.hotkey,
    run: () => {
      void navigate({ to: page.to });
    },
  }));

  const create: ReadonlyArray<Action> = [
    canManageProjects && {
      id: "create:project",
      label: "New project",
      icon: <Icons.Plus />,
      run: () => {
        createProjectDialogHandle.open(null);
      },
    },
    canManageClients && {
      id: "create:client",
      label: "New client",
      icon: <Icons.Plus />,
      run: () => {
        createClientDialogHandle.open(null);
      },
    },
    canManageActivities && {
      id: "create:activity",
      label: "New activity",
      icon: <Icons.Plus />,
      run: () => {
        createActivityDialogHandle.open(null);
      },
    },
    canManageBilling && {
      id: "create:spend",
      label: "Add spend",
      icon: <Icons.Plus />,
      run: () => {
        spendDialogHandle.openWithPayload({ kind: "create", target: null });
      },
    },
  ].filter((action) => action !== false);

  const records: Array<ActionGroup> = [];

  if (canManageProjects) {
    records.push({
      value: "Projects",
      items: projects.map((project) => ({
        id: `project:${project.id}`,
        label: project.name,
        icon: <ColorDot color={project.color} />,
        detail: archivedDetail(project),
        run: () => {
          void navigate({
            to: "/$workspaceSlug/projects/$projectId",
            params: (params) => ({ ...params, projectId: project.id }),
          });
        },
      })),
    });
  }

  if (canManageClients) {
    records.push({
      value: "Clients",
      items: clients.map((client) => ({
        id: `client:${client.id}`,
        label: client.name,
        icon: <Icons.UserGroup />,
        detail: archivedDetail(client),
        run: () => {
          void navigate({
            to: "/$workspaceSlug/clients/$clientId",
            params: (params) => ({ ...params, clientId: client.id }),
          });
        },
      })),
    });
  }

  if (canManageActivities) {
    records.push({
      value: "Activities",
      items: activities.map((activity) => ({
        id: `activity:${activity.id}`,
        label: activity.name,
        icon: <Icons.Tag />,
        detail: archivedDetail(activity),
        run: () => {
          void navigate({
            to: "/$workspaceSlug/activities/$activityId",
            params: (params) => ({ ...params, activityId: activity.id }),
          });
        },
      })),
    });
  }

  return {
    actions: [
      { value: "Go to", items: goTo },
      { value: "Create", items: create },
    ].filter((group) => group.items.length > 0),
    records,
  };
}
