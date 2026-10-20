import {
  createFileRoute,
  notFound,
  Outlet,
  useMatchRoute,
} from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Fragment } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { AppShell } from "#components/app-shell/app-shell.tsx";
import { CreateActivityDialog } from "#features/activity/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activity/delete-activity-dialog.tsx";
import { CreateClientDialog } from "#features/client/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/client/delete-client-dialog.tsx";
import { DeleteIntegrationDialog } from "#features/integration/delete-integration-dialog.tsx";
import { CreateProjectDialog } from "#features/project/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#features/project/delete-project-dialog.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AppSidebar } from "./-components/app-sidebar.tsx";
import { SettingsSidebar } from "./-components/settings-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
)({
  beforeLoad: ({ context: { workspaces }, params }) => {
    const activeWorkspace = workspaces.find(
      (workspace) => workspace.slug === params.workspaceSlug
    );

    if (!activeWorkspace) {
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
        ],
        { concurrency: "unbounded", discard: true }
      )
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  const matchRoute = useMatchRoute();

  const isSettings = Boolean(
    matchRoute({
      to: "/$workspaceSlug/settings",
      fuzzy: true,
      includeSearch: false,
    })
  );

  // Keep preloaded catalogs subscribed while this Workspace is open; surface query errors.
  useWorkspaceAtomSuspense(listProjectsQuery);
  useWorkspaceAtomSuspense(listClientsQuery);
  useWorkspaceAtomSuspense(listActivitiesQuery);

  return (
    /* Force rerenders when workspace changes */
    <Fragment key={workspace.id}>
      <AppShell
        sidebar={isSettings ? <SettingsSidebar /> : <AppSidebar />}
        isCollapsible={!isSettings}
      >
        <Outlet />
      </AppShell>
      <CreateProjectDialog />
      <DeleteProjectDialog />
      <CreateActivityDialog />
      <DeleteActivityDialog />
      <CreateClientDialog />
      <DeleteClientDialog />
      <DeleteIntegrationDialog />
    </Fragment>
  );
}
