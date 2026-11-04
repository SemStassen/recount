import { ClientId } from "@recount/kernel";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getClientQuery } from "#atoms/clients.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { ClientDetailPage } from "#features/clients/client-detail-page.tsx";
import { hasWorkspacePermission } from "#lib/workspace-permission.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/$clientId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ clientId: ClientId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageCatalog"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug/clients", params, replace: true });
    }
  },
  loader: async ({ context: { workspaceId }, params }) => {
    const client = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getClientQuery(workspaceId, { id: params.clientId })
      ).pipe(
        Effect.catchTag("rpc/v1/ClientNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (client === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { client };
  },
  component: ClientDetailPage,
});
