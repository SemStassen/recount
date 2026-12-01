import { createFileRoute, notFound } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { WorkspaceLayout } from "./-components/workspace-layout.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug"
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
      throw notFound();
    }

    return {
      workspaceId: activeWorkspace.id,
    };
  },
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(
      listProjectsQuery(workspaceId),
      listClientsQuery(workspaceId),
      listActivitiesQuery(workspaceId),
      // The sidebars read the role for their permission checks, so the first render has it.
      getSelfWorkspaceMemberQuery(workspaceId),
      // The calendar's week start reads it, so the first render is already right.
      getUserPreferencesQuery
    );
  },
  component: WorkspaceLayout,
});
