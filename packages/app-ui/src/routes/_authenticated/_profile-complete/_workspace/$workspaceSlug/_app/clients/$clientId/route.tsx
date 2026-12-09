import { ClientId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/client.ts";
import { ClientDetailLayout } from "#features/client/client-detail-layout.tsx";
import { preloadQueries } from "#runtime/preload-queries.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ clientId: ClientId }))(params).pipe(
        Option.getOrThrowWith(() => notFound())
      ),
  },
  loader: async ({ context: { workspaceId }, params }) => {
    const [client] = await Promise.all([
      appRuntime.runPromise(
        AtomRegistry.getResult(
          appAtomRegistry,
          getClientQuery(workspaceId, { id: params.clientId })
        ).pipe(
          Effect.catchTag("client/ClientNotFoundError", () =>
            Effect.succeed(null)
          )
        )
      ),
      preloadQueries(getViewableBillingQuery(workspaceId)),
    ]);

    if (client === null) {
      throw notFound();
    }

    return { client };
  },
  component: ClientDetailLayout,
});
