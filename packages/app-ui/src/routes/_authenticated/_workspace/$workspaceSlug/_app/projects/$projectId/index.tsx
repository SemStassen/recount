import { ProjectId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getProjectQuery } from "#atoms/projects.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { getViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { ProjectDetailPage } from "#features/projects/project-detail-page.tsx";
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
    // The Spend section reads the Spends and members.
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
      appRuntime.runPromise(
        Effect.all(
          [
            AtomRegistry.getResult(
              appAtomRegistry,
              getViewableSpendsQuery(workspaceId),
              { suspendOnWaiting: true }
            ),
            AtomRegistry.getResult(
              appAtomRegistry,
              listWorkspaceMembersQuery(workspaceId),
              { suspendOnWaiting: true }
            ),
          ],
          { concurrency: "unbounded", discard: true }
        )
      ),
    ]);

    if (project === null) {
      throw notFound();
    }

    return { project };
  },
  component: ProjectDetailRoute,
});

function ProjectDetailRoute() {
  const { projectId } = Route.useParams();
  const navigate = Route.useNavigate();

  return (
    <ProjectDetailPage
      key={projectId}
      projectId={projectId}
      onProjectDeleted={() => {
        void navigate({ to: "/$workspaceSlug/projects" });
      }}
    />
  );
}
