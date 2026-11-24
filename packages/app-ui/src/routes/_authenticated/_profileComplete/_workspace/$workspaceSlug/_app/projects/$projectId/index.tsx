import { ProjectId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getProjectQuery } from "#atoms/project.ts";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { ProjectDetailPage } from "#features/project/project-detail-page.tsx";
import { preloadQueries } from "#runtime/preload-queries.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ projectId: ProjectId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  loader: async ({ context: { workspaceId }, params }) => {
    const [project] = await Promise.all([
      appRuntime.runPromise(
        AtomRegistry.getResult(
          appAtomRegistry,
          getProjectQuery(workspaceId, { projectId: params.projectId })
        ).pipe(
          Effect.catchTag("project/ProjectNotFoundError", () =>
            Effect.succeed(null)
          )
        )
      ),
      preloadQueries(
        listViewableSpendsQuery(workspaceId),
        listWorkspaceMembersQuery(workspaceId),
        getViewableBillingQuery(workspaceId)
      ),
    ]);

    if (project === null) {
      throw notFound();
    }

    return { project };
  },
  component: ProjectDetailPage,
});
