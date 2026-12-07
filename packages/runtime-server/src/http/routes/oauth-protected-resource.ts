import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { McpResourceServer, mcpResources } from "#auth";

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
