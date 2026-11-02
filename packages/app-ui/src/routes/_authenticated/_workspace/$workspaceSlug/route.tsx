import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Fragment } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { CreateActivityDialog } from "#features/activity/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activity/delete-activity-dialog.tsx";
import { CreateClientDialog } from "#features/client/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/client/delete-client-dialog.tsx";
import { DeleteIntegrationDialog } from "#features/integration/delete-integration-dialog.tsx";
import { CreateProjectDialog } from "#features/project/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#features/project/delete-project-dialog.tsx";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useRequestedReviewDay } from "#features/time-tracking/work-suggestions/use-requested-review-day.ts";
import { useShareActiveWorkspaceWithHost } from "#features/time-tracking/work-suggestions/use-share-active-workspace-with-host.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
)({
  beforeLoad: ({ context: { workspaces }, params }) => {
    const activeWorkspace = workspaces.find(
      (workspace) => workspace.slug === params.workspaceSlug
    );

    if (activeWorkspace == null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return {
      workspace: activeWorkspace,
    };
  },
  loader: async ({ context: { workspace } }) => {
    await appRuntime.runPromise(
      Effect.all(
        [
          AtomRegistry.getResult(
            appAtomRegistry,
            listProjectsQuery(workspace.id),
            { suspendOnWaiting: true }
          ),
          AtomRegistry.getResult(
            appAtomRegistry,
            listClientsQuery(workspace.id),
            { suspendOnWaiting: true }
          ),
          AtomRegistry.getResult(
            appAtomRegistry,
            listActivitiesQuery(workspace.id),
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
  const { workspace, workspaces } = Route.useRouteContext();

  // Keep preloaded catalogs subscribed while this Workspace is open; surface query errors.
  useWorkspaceAtomSuspense(listProjectsQuery);
  useWorkspaceAtomSuspense(listClientsQuery);
  useWorkspaceAtomSuspense(listActivitiesQuery);
  useShareActiveWorkspaceWithHost(workspace);
  useRequestedReviewDay(workspaces);

  return (
    /* Force rerenders when workspace changes */
    <Fragment key={workspace.id}>
      <Outlet />
      <CreateProjectDialog />
      <DeleteProjectDialog />
      <CreateActivityDialog />
      <DeleteActivityDialog />
      <CreateClientDialog />
      <DeleteClientDialog />
      <DeleteIntegrationDialog />
      <SupportDialog />
    </Fragment>
  );
}
