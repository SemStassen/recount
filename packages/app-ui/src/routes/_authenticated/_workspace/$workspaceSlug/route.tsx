import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Fragment } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { CreateActivityDialog } from "#features/activities/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activities/delete-activity-dialog.tsx";
import { CreateClientDialog } from "#features/clients/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/clients/delete-client-dialog.tsx";
import { CreateProjectDialog } from "#features/projects/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#features/projects/delete-project-dialog.tsx";
import { DisconnectIntegrationDialog } from "#features/settings/integrations/disconnect-integration-dialog.tsx";
import { LeaveWorkspaceDialog } from "#features/settings/members/leave-workspace-dialog.tsx";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useRequestedReviewDay } from "#features/time-entries/work-suggestions/use-requested-review-day.ts";
import { useShareActiveWorkspaceWithHost } from "#features/time-entries/work-suggestions/use-share-active-workspace-with-host.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useReloadRoutesOnRoleChange } from "#hooks/use-reload-routes-on-role-change.ts";
import {
  useWorkspace,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
)({
  beforeLoad: async ({ params }) => {
    const workspaces = await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, listWorkspacesQuery, {
        suspendOnWaiting: true,
      })
    );

    const activeWorkspace = workspaces.find(
      (workspace) => workspace.slug === params.workspaceSlug
    );

    if (!activeWorkspace) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return {
      workspaceId: activeWorkspace.id,
    };
  },
  loader: async ({ context: { workspaceId } }) => {
    await appRuntime.runPromise(
      Effect.all(
        [
          AtomRegistry.getResult(
            appAtomRegistry,
            listProjectsQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          AtomRegistry.getResult(
            appAtomRegistry,
            listClientsQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          AtomRegistry.getResult(
            appAtomRegistry,
            listActivitiesQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          // The sidebars read the role for their permission checks, so the first render has it.
          AtomRegistry.getResult(
            appAtomRegistry,
            getSelfWorkspaceMemberQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          // Admins' pages read billing with Suspense; for Members this makes no request.
          AtomRegistry.getResult(
            appAtomRegistry,
            getViewableBillingQuery(workspaceId),
            { suspendOnWaiting: true }
          ),
          // The calendar's week start reads it, so the first render is already right.
          AtomRegistry.getResult(appAtomRegistry, getUserPreferencesQuery, {
            suspendOnWaiting: true,
          }),
        ],
        { concurrency: "unbounded", discard: true }
      )
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const workspace = useWorkspace();

  // Keep preloaded queries subscribed while this Workspace is open, so route preloads read the
  // cache instead of fetching again; surface query errors.
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  useWorkspaceAtomSuspense(listProjectsQuery);
  useWorkspaceAtomSuspense(listClientsQuery);
  useWorkspaceAtomSuspense(listActivitiesQuery);
  useWorkspaceAtomSuspense(getViewableBillingQuery);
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
      <DisconnectIntegrationDialog />
      <LeaveWorkspaceDialog />
      <SupportDialog />
    </Fragment>
  );
}
