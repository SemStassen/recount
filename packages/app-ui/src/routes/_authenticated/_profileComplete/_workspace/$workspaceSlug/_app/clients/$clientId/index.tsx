import { ClientId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getClientQuery } from "#atoms/client.ts";
import { ClientDetailPage } from "#features/client/client-detail-page.tsx";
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
  loader: async ({ context: { workspaceId }, params }) => {
    const client = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getClientQuery(workspaceId, { clientId: params.clientId })
      ).pipe(
        Effect.catchTag("client/ClientNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (client === null) {
      throw notFound();
    }

    return { client };
  },
  component: ClientDetailPage,
});
