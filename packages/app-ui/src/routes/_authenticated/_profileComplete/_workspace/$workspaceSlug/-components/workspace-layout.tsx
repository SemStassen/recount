import { Outlet } from "@tanstack/react-router";
import { Fragment } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { CreateActivityDialog } from "#features/activity/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activity/delete-activity-dialog.tsx";
import { CreateClientDialog } from "#features/client/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/client/delete-client-dialog.tsx";
import { CreateProjectDialog } from "#features/project/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#features/project/delete-project-dialog.tsx";
import { DisconnectIntegrationDialog } from "#features/settings/integrations/disconnect-integration-dialog.tsx";
import { LeaveWorkspaceDialog } from "#features/settings/leave-workspace-dialog.tsx";
import { DeleteSpendDialog } from "#features/spend/delete-spend-dialog.tsx";
import { SpendDialog } from "#features/spend/spend-dialog.tsx";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useRequestedReviewDay } from "#features/time-entry/work-suggestions/use-requested-review-day.ts";
import { useShareActiveWorkspaceWithHost } from "#features/time-entry/work-suggestions/use-share-active-workspace-with-host.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useReloadRoutesOnRoleChange } from "#hooks/use-reload-routes-on-role-change.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";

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
      <DeleteProjectDialog />
      <CreateActivityDialog />
      <DeleteActivityDialog />
      <CreateClientDialog />
      <DeleteClientDialog />
      <SpendDialog />
      <DeleteSpendDialog />
      <DisconnectIntegrationDialog />
      <LeaveWorkspaceDialog />
      <SupportDialog />
    </Fragment>
  );
}
