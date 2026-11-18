import { useAtomValue } from "@effect/atom-react";
import { Icons } from "@recount/ui/icons";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { getRouteApi } from "@tanstack/react-router";
import type { DateTime } from "effect";
import type { ReactNode } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { startAction } from "#components/confirm-action-dialog.tsx";
import { createActivity } from "#features/activities/activity-actions.ts";
import { createClient } from "#features/clients/client-actions.ts";
import { createProject } from "#features/projects/project-actions.ts";
import { addSpend } from "#features/spend/spend-actions.ts";
import { useActionContext } from "#hooks/use-action-context.ts";
import { actionScopesAtom } from "#hooks/use-action-scope.ts";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { bindAction } from "#lib/action.ts";
import type { ActionContext, BoundAction } from "#lib/action.ts";

/** One thing a person can do from the command menu, and from its shortcut when it has one. */
export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  /** Muted text after the label, such as "Archived". */
  readonly detail?: string | undefined;
  readonly run: () => void;
}

export interface CommandMenuEntryGroup {
  readonly value: string;
  readonly items: ReadonlyArray<CommandMenuEntry>;
}

export interface WorkspaceActions {
  /** Shown before anything is typed. */
  readonly actions: ReadonlyArray<CommandMenuEntryGroup>;
  /** Shown once a search is typed: Projects, Clients and Activities by name. */
  readonly records: ReadonlyArray<CommandMenuEntryGroup>;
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

/** The available actions, as command menu items with ids unique within `group`. */
function toMenuActions(
  group: string,
  actions: ReadonlyArray<BoundAction>,
  context: ActionContext
): ReadonlyArray<CommandMenuEntry> {
  return actions.flatMap((action) => {
    if (!action.isAvailable(context)) {
      return [];
    }

    return [
      {
        id: `${group}:${action.label}`,
        label: action.label,
        icon: <action.icon />,
        hotkey: action.hotkey,
        run: () => {
          void startAction(action, context);
        },
      },
    ];
  });
}

/** The actions for the whole Workspace. A role sees only what it may open or create. */
export function useWorkspaceActions(): WorkspaceActions {
  const navigate = workspaceRoute.useNavigate();
  const pages = useWorkspacePages();
  const context = useActionContext();
  const scopes = useAtomValue(actionScopesAtom);

  // The latest subject on screen comes first.
  const onScreen: ReadonlyArray<CommandMenuEntryGroup> = scopes
    .toReversed()
    .map((scope) => ({
      value: scope.title,
      items: toMenuActions(scope.title, scope.actions, context),
    }));

  const canManageProjects = useWorkspacePermission("manageProjects");
  const canManageClients = useWorkspacePermission("manageClients");
  const canManageActivities = useWorkspacePermission("manageActivities");

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  const goTo: ReadonlyArray<CommandMenuEntry> = pages.map((page) => ({
    id: `go-to:${page.to}`,
    label: `Go to ${page.label}`,
    icon: <page.icon />,
    hotkey: page.hotkey,
    run: () => {
      void navigate({ to: page.to });
    },
  }));

  const create = toMenuActions(
    "create",
    [
      bindAction(createProject, undefined),
      bindAction(createClient, undefined),
      bindAction(createActivity, undefined),
      bindAction(addSpend, null),
    ],
    context
  );

  const records: Array<CommandMenuEntryGroup> = [];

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
      ...onScreen,
      { value: "Go to", items: goTo },
      { value: "Create", items: create },
    ].filter((group) => group.items.length > 0),
    records,
  };
}
