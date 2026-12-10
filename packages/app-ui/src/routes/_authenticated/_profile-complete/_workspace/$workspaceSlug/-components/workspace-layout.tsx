import { Outlet } from "@tanstack/react-router";
import { Fragment } from "react";

import { ActionRunnerProvider } from "#action/action-runner.tsx";
import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AgentSpendConfirmDialog } from "#components/agent-spend-confirm-dialog.tsx";
import { CreateActivityDialog } from "#features/activity/create-activity-dialog.tsx";
import { CreateClientDialog } from "#features/client/create-client-dialog.tsx";
import { CommandMenu } from "#features/command-menu/command-menu.tsx";
import { CreateProjectDialog } from "#features/project/create-project-dialog.tsx";
import { SpendDialog } from "#features/spend/spend-dialog.tsx";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useRequestedReviewDay } from "#features/time-entry/work-suggestions/use-requested-review-day.ts";
import { useShareActiveWorkspaceWithHost } from "#features/time-entry/work-suggestions/use-share-active-workspace-with-host.ts";
import { useReloadRoutesOnRoleChange } from "#hooks/use-reload-routes-on-role-change.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";

export function WorkspaceLayout() {
  const workspace = useWorkspace();

  // Keep preloaded queries subscribed while this Workspace is open, so route preloads read the
  // cache instead of fetching again; surface query errors.
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  useWorkspaceQuerySuspense(listProjectsQuery);
  useWorkspaceQuerySuspense(listClientsQuery);
  useWorkspaceQuerySuspense(listActivitiesQuery);
  useReloadRoutesOnRoleChange();
  useShareActiveWorkspaceWithHost(workspace);
  useRequestedReviewDay(workspaces);

  return (
    <Fragment key={workspace.id}>
      <ActionRunnerProvider>
        <Outlet />
        <CreateProjectDialog />
        <CreateActivityDialog />
        <CreateClientDialog />
        <SpendDialog />
        <AgentSpendConfirmDialog />
        <SupportDialog />
        <CommandMenu />
      </ActionRunnerProvider>
    </Fragment>
  );
}
