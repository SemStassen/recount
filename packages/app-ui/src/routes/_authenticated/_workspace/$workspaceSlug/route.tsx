import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { WorkspaceLayout } from "./-components/workspace-layout.tsx";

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
          // The calendar's week start reads it, so the first render is already right.
          AtomRegistry.getResult(appAtomRegistry, getUserPreferencesQuery, {
            suspendOnWaiting: true,
          }),
        ],
        { concurrency: "unbounded", discard: true }
      )
    );
  },
  component: WorkspaceLayout,
});
