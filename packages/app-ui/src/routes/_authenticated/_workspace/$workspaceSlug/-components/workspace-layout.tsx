import { Outlet } from "@tanstack/react-router";
import { Fragment } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { ConfirmActionDialog } from "#components/confirm-action-dialog.tsx";
import { CreateActivityDialog } from "#features/activities/create-activity-dialog.tsx";
import { CreateClientDialog } from "#features/clients/create-client-dialog.tsx";
import { CommandMenu } from "#features/command-menu/command-menu.tsx";
import { CreateProjectDialog } from "#features/projects/create-project-dialog.tsx";
import { SpendDialog } from "#features/spend/spend-dialog.tsx";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useRequestedReviewDay } from "#features/time-entries/work-suggestions/use-requested-review-day.ts";
import { useShareActiveWorkspaceWithHost } from "#features/time-entries/work-suggestions/use-share-active-workspace-with-host.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useReloadRoutesOnRoleChange } from "#hooks/use-reload-routes-on-role-change.ts";
import {
  useWorkspace,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";

export function WorkspaceLayout() {
  const workspace = useWorkspace();

  // Keep preloaded queries subscribed while this Workspace is open, so route preloads read the
  // cache instead of fetching again; surface query errors.
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  useWorkspaceAtomSuspense(listProjectsQuery);
  useWorkspaceAtomSuspense(listClientsQuery);
  useWorkspaceAtomSuspense(listActivitiesQuery);
  useReloadRoutesOnRoleChange();
  useShareActiveWorkspaceWithHost(workspace);
  useRequestedReviewDay(workspaces);

  return (
    <Fragment key={workspace.id}>
      <Outlet />
      <CreateProjectDialog />
      <CreateActivityDialog />
      <CreateClientDialog />
      <SpendDialog />
      <SupportDialog />
      <ConfirmActionDialog />
      <CommandMenu />
    </Fragment>
  );
}
