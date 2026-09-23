import { ProjectId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import * as AtomRegistry from "effect/unstable/reactivity/AtomRegistry";

import { getProjectQuery } from "#/atoms/projects.ts";
import { appAtomRegistry } from "#/atoms/registry.ts";
import { AppPage } from "#/components/app-page.tsx";
import { appRuntime } from "#/lib/services/runtime.ts";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/projects/$projectId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ projectId: ProjectId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  loader: async ({ context: { workspace }, params }) => {
    const project = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getProjectQuery(workspace.id, params.projectId)
      ).pipe(
        Effect.catchTag("rpc/v1/ProjectNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (project === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { project };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { project } = Route.useLoaderData();

  return (
    <AppPage title={project.name} description="Project details">
      <dl>
        <dt>Billing</dt>
        <dd>{project.isBillable ? "Billable" : "Non-billable"}</dd>
      </dl>
    </AppPage>
  );
}
