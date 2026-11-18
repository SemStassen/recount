import { ProjectId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getProjectQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { ProjectDetailPage } from "#features/projects/project-detail-page.tsx";
import { spendsTableQueries } from "#features/spend/spends-table.tsx";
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
          getProjectQuery(workspaceId, { id: params.projectId })
        ).pipe(
          Effect.catchTag("rpc/v1/ProjectNotFoundError", () =>
            Effect.succeed(null)
          )
        )
      ),
      preloadQueries(...spendsTableQueries(workspaceId)),
    ]);

    if (project === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { project };
  },
  component: ProjectDetailPage,
});
