// oxlint-disable-next-line effecttsgo/node-builtin-import -- NodeHttpServer.make takes node:http createServer.
import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { Database, sessionsTable } from "@recount/db";
import { generateUuid } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import type { McpResource } from "@recount/protocol/oauth";
import { eq } from "drizzle-orm";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import {
  HttpClient,
  HttpClientResponse,
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { NetAddress } from "effect/net";

import { BetterAuth, McpResourceServer, WorkspaceMemberResolver } from "#auth";
import type { McpResourceServerOptions } from "#auth";
import type { CodeExecutor } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { oauthProtectedResourceRouterLayer } from "../../src/http/routes/oauth-protected-resource.ts";
import { mcpRouterLayer } from "../../src/mcp/mcp-router.ts";
import { unexpectedMailer } from "./runtime.ts";

const webAppOrigin = "https://app.recount.test";

export const mcpClientId = "https://client.example/oauth-client.json";

const redirectUri = "https://client.example/callback";

const RedirectBody = Schema.Struct({ url: Schema.NonEmptyString });

const AccessTokenBody = Schema.Struct({ access_token: Schema.NonEmptyString });

interface McpRequestBody {
  readonly id: number;
  readonly method: string;
  readonly params?: {
    readonly name: string;
    readonly arguments: Record<string, string>;
  };
}

export const readJson = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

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
  const database = yield* Database;
  const otpRef = yield* Ref.make("");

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

  const testMailer = Mailer.of({
    ...unexpectedMailer,
    sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
  });

  const cimdHttpClient = HttpClient.make((request) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json({
          client_id: mcpClientId,
          client_name: "Example MCP Client",
          redirect_uris: [redirectUri],
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        })
      )
    )
  );

  const authLayer = BetterAuth.layer({
    secret: Redacted.make("0123456789abcdef0123456789abcdef"),
    baseUrl: apiOrigin,
    webAppOrigin,
    trustedOrigins: [webAppOrigin],
    mcpOrigin,
  }).pipe(
    Layer.provide(Layer.succeed(Mailer, testMailer)),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, cimdHttpClient)),
    Layer.provide(WorkspaceMemberResolver.layer)
  );

  const runtimeContext = yield* Effect.context<
    | WorkspaceExecutionDependencies
    | WorkspaceMemberResolver
    | CodeExecutor
    | McpCallRateLimit
  >().pipe(Effect.provide(WorkspaceMemberResolver.layer));

  const betterAuth = yield* BetterAuth.pipe(Effect.provide(authLayer));

  const authHandle = (request: Request) =>
    betterAuth.use(async (client) => await client.handler(request));

  yield* authorizationServer.serve(
    Effect.gen(function* () {
      const webRequest = yield* HttpServerRequest.toWeb(
        yield* HttpServerRequest.HttpServerRequest
      ).pipe(
        Effect.mapError(
          (reason) => new HttpServerError.HttpServerError({ reason })
        )
      );

      return HttpServerResponse.fromWeb(yield* authHandle(webRequest));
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

  const signIn = Effect.fnUntraced(function* (
    workspaceMember: SeededWorkspaceMember
  ) {
    yield* authHandle(
      new Request(`${apiOrigin}/api/auth/email-otp/send-verification-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: workspaceMember.user.email,
          type: "sign-in",
        }),
      })
    );

    const signInResponse = yield* authHandle(
      new Request(`${apiOrigin}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: workspaceMember.user.email,
          otp: yield* Ref.get(otpRef),
        }),
      })
    );

    yield* database.drizzle
      .update(sessionsTable)
      .set({ lastActiveWorkspaceId: workspaceMember.actor.workspaceId })
      .where(eq(sessionsTable.userId, workspaceMember.user.id))
      .execute();

    return {
      cookie: signInResponse.headers
        .getSetCookie()
        .map((part) => part.split(";")[0])
        .join("; "),
      sessionToken: signInResponse.headers.get("set-auth-token") ?? "",
    };
  });

  /** Runs authorization code with PKCE. A consent the user already gave skips the consent step. */
  const mintAccessToken = Effect.fnUntraced(function* ({
    cookie,
    scope,
    resource,
  }: {
    readonly cookie: string;
    readonly scope: string;
    readonly resource: string;
  }) {
    const codeVerifier = "0123456789abcdef0123456789abcdef0123456789abc";

    const digest = yield* Effect.promise(
      async () =>
        await globalThis.crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(codeVerifier)
        )
    );

    const authUrl = new URL(`${apiOrigin}/api/auth/oauth2/authorize`);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", mcpClientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", scope);
    authUrl.searchParams.set("resource", resource);
    authUrl.searchParams.set(
      "code_challenge",
      Buffer.from(digest).toString("base64url")
    );
    authUrl.searchParams.set("code_challenge_method", "S256");

    const authorizeResponse = yield* authHandle(
      new Request(authUrl, { headers: { cookie } })
    );

    const location = new URL(authorizeResponse.headers.get("location") ?? "");

    const codeUrl =
      location.origin === webAppOrigin
        ? new URL(
            (yield* readJson(
              yield* authHandle(
                new Request(`${apiOrigin}/api/auth/oauth2/consent`, {
                  method: "POST",
                  headers: {
                    "content-type": "application/json",
                    cookie,
                    origin: webAppOrigin,
                  },
                  body: JSON.stringify({
                    accept: true,
                    scope,
                    oauth_query: location.search.slice(1),
                  }),
                })
              ),
              RedirectBody
            )).url
          )
        : location;

    const tokenResponse = yield* authHandle(
      new Request(`${apiOrigin}/api/auth/oauth2/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: codeUrl.searchParams.get("code") ?? "",
          redirect_uri: redirectUri,
          client_id: mcpClientId,
          code_verifier: codeVerifier,
          resource,
        }),
      })
    );

    return (yield* readJson(tokenResponse, AccessTokenBody)).access_token;
  });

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

  /** Signs claims with the authorization server's key, to send a token that it never mints. */
  const signJwt = (payload: Schema.JsonObject) =>
    betterAuth.use(async (client) => {
      const signed = await client.api.signJWT({ body: { payload } });

      return signed.token;
    });

  const getDiscovery = (path: string) =>
    Effect.promise(
      async () => await web.handler(new Request(`${mcpOrigin}${path}`))
    );

  return {
    apiOrigin,
    mcpOrigin,
    signIn,
    mintAccessToken,
    postMcp,
    postMcpToResourceServer,
    signJwt,
    getDiscovery,
  };
});
