import { mcpResources } from "@recount/protocol/oauth";
import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { McpResourceServer } from "#auth";

/** RFC 9728 puts the well-known path between the host and the path of the resource: https://datatracker.ietf.org/doc/html/rfc9728#section-3.1 */
export const oauthProtectedResourceRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const mcpResourceServer = yield* McpResourceServer;

    for (const mcpResource of Object.values(mcpResources)) {
      yield* router.add(
        "GET",
        `/.well-known/oauth-protected-resource${mcpResource.path}`,
        Effect.map(
          mcpResourceServer.protectedResourceMetadata(mcpResource),
          (metadata) => HttpServerResponse.jsonUnsafe(metadata)
        )
      );
    }
  })
);
