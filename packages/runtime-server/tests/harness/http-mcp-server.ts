// oxlint-disable-next-line effecttsgo/node-builtin-import -- NodeHttpServer.make takes node:http createServer.
import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { generateUuid } from "@recount/kernel";
import type { McpResource } from "@recount/protocol/oauth";
import { Effect, Layer } from "effect";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { NetAddress } from "effect/net";

import { McpResourceServer, WorkspaceMemberResolver } from "#auth";
import type { McpResourceServerOptions } from "#auth";
import type { CodeExecutor } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import { oauthProtectedResourceRouterLayer } from "../../src/http/routes/oauth-protected-resource.ts";
import { mcpRouterLayer } from "../../src/mcp/mcp-router.ts";
import { makeOauthAuthorizationServer } from "./oauth.ts";

interface McpRequestBody {
  readonly id: number;
  readonly method: string;
  readonly params?: {
    readonly name: string;
    readonly arguments: Record<string, string>;
  };
}

const postMcpTo = (
  handler: (request: Request) => Promise<Response>,
  origin: string,
  mcpResource: McpResource,
  body: McpRequestBody,
  headers: Record<string, string>
) =>
  Effect.promise(
    async () =>
      await handler(
        new Request(`${origin}${mcpResource.path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2026-07-28",
            "mcp-method": body.method,
            ...(body.params !== undefined && {
              "mcp-name": body.params.name,
            }),
            ...headers,
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            ...body,
            params: {
              ...body.params,
              _meta: {
                "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                "io.modelcontextprotocol/clientCapabilities": {},
              },
            },
          }),
        })
      )
  );

/**
 * Serves `/mcp`, `/mcp/readonly` and their resource metadata on the MCP origin. A real Better Auth on
 * the test database is the authorization server. It listens on a loopback port, because the MCP
 * server fetches its keys over HTTP, as in production.
 */
export const makeHttpMcpServer = Effect.fnUntraced(function* () {
  // Better Auth seeds its OAuth resources once per process and resource URL, but each test has a new database.
  const mcpOrigin = `https://${generateUuid()}.recount.test`;

  const authorizationServer = yield* NodeHttpServer.make(createServer, {
    host: "127.0.0.1",
    port: 0,
  }).pipe(Effect.orDie);

  if (!NetAddress.isInetAddressV4(authorizationServer.address)) {
    return yield* Effect.die(
      new Error("The authorization server listens on IPv4 loopback.")
    );
  }

  const apiOrigin = `http://127.0.0.1:${authorizationServer.address.port}`;

  const authorization = yield* makeOauthAuthorizationServer({
    baseUrl: apiOrigin,
    mcpOrigin,
  });

  const runtimeContext = yield* Effect.context<
    | WorkspaceExecutionDependencies
    | WorkspaceMemberResolver
    | CodeExecutor
    | McpCallRateLimit
  >().pipe(Effect.provide(WorkspaceMemberResolver.layer));

  yield* authorizationServer.serve(
    Effect.gen(function* () {
      const webRequest = yield* HttpServerRequest.toWeb(
        yield* HttpServerRequest.HttpServerRequest
      ).pipe(
        Effect.mapError(
          (reason) => new HttpServerError.HttpServerError({ reason })
        )
      );

      return HttpServerResponse.fromWeb(
        yield* authorization.handle(webRequest)
      );
    })
  );

  const makeMcpHandler = (resourceServer: McpResourceServerOptions) =>
    Effect.acquireRelease(
      Effect.sync(() =>
        HttpRouter.toWebHandler(
          Layer.merge(mcpRouterLayer, oauthProtectedResourceRouterLayer).pipe(
            Layer.provide(McpResourceServer.layer(resourceServer)),
            Layer.provide(Layer.succeedContext(runtimeContext))
          ),
          { disableLogger: true }
        )
      ),
      ({ dispose }) =>
        Effect.promise(async () => {
          await dispose();
        })
    );

  const web = yield* makeMcpHandler({ mcpOrigin, apiOrigin });

  const postMcp = (
    mcpResource: McpResource,
    body: McpRequestBody,
    headers: Record<string, string>
  ) => postMcpTo(web.handler, mcpOrigin, mcpResource, body, headers);

  /**
   * Posts to an MCP server that names other origins, such as another stage's. It uses the same
   * authorization server, so only the expected audience or issuer differs.
   */
  const postMcpToResourceServer = Effect.fnUntraced(function* (
    resourceServer: McpResourceServerOptions,
    mcpResource: McpResource,
    body: McpRequestBody,
    headers: Record<string, string>
  ) {
    const { handler } = yield* makeMcpHandler(resourceServer);

    return yield* postMcpTo(
      handler,
      resourceServer.mcpOrigin,
      mcpResource,
      body,
      headers
    );
  });

  const getDiscovery = (path: string) =>
    Effect.promise(
      async () => await web.handler(new Request(`${mcpOrigin}${path}`))
    );

  return {
    apiOrigin,
    mcpOrigin,
    signIn: authorization.signIn,
    mintAccessToken: authorization.mintAccessToken,
    postMcp,
    postMcpToResourceServer,
    signJwt: authorization.signJwt,
    getDiscovery,
  };
});
