import { Database, sessionsTable } from "@recount/db";
import { generateUuid } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import { HttpClient, HttpClientResponse, HttpRouter } from "effect/http";

import { BetterAuth, WorkspaceActorResolver } from "#auth";
import type { McpResource } from "#auth";
import type { CodeExecutor } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { RateLimits } from "#rate-limits";

import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { wellKnownRouterLayer } from "../../src/http/routes/well-known.ts";
import { mcpRouterLayer } from "../../src/mcp/mcp-router.ts";
import { unexpectedMailer } from "./runtime.ts";

const webAppOrigin = "https://app.recount.test";

export const mcpClientId = "https://client.example/oauth-client.json";

const redirectUri = "https://client.example/callback";

const RedirectBody = Schema.Struct({ url: Schema.NonEmptyString });

const AccessTokenBody = Schema.Struct({ access_token: Schema.NonEmptyString });

export const readJson = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

/** Serves `/mcp`, `/mcp/readonly` and discovery through a real Better Auth on the test database. */
export const makeHttpMcpServer = Effect.fnUntraced(function* () {
  // Better Auth seeds its OAuth resources once per process and base URL, but each test has a new database.
  const baseUrl = `https://${generateUuid()}.recount.test`;
  const database = yield* Database;
  const otpRef = yield* Ref.make("");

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
    baseUrl,
    webAppOrigin,
    trustedOrigins: [webAppOrigin],
  }).pipe(
    Layer.provide(Layer.succeed(Mailer, testMailer)),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, cimdHttpClient)),
    Layer.provide(WorkspaceActorResolver.layer)
  );

  const runtimeContext = yield* Effect.context<
    | WorkspaceExecutionDependencies
    | WorkspaceActorResolver
    | CodeExecutor
    | RateLimits
  >().pipe(Effect.provide(WorkspaceActorResolver.layer));

  const betterAuth = yield* BetterAuth.pipe(Effect.provide(authLayer));

  const authHandle = (request: Request) =>
    betterAuth.use(async (client) => await client.handler(request));

  const web = yield* Effect.acquireRelease(
    Effect.sync(() =>
      HttpRouter.toWebHandler(
        Layer.merge(mcpRouterLayer, wellKnownRouterLayer).pipe(
          Layer.provide(Layer.succeed(BetterAuth, betterAuth)),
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

  const signIn = Effect.fnUntraced(function* (
    workspaceMember: SeededWorkspaceMember
  ) {
    yield* authHandle(
      new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: workspaceMember.user.email,
          type: "sign-in",
        }),
      })
    );

    const signInResponse = yield* authHandle(
      new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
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

    const authUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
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
                new Request(`${baseUrl}/api/auth/oauth2/consent`, {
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
      new Request(`${baseUrl}/api/auth/oauth2/token`, {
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
    body: {
      readonly id: number;
      readonly method: string;
      readonly params?: {
        readonly name: string;
        readonly arguments: Record<string, string>;
      };
    },
    headers: Record<string, string>
  ) =>
    Effect.promise(
      async () =>
        await web.handler(
          new Request(`${baseUrl}${mcpResource.path}`, {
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

  const getDiscovery = (path: string) =>
    Effect.promise(
      async () => await web.handler(new Request(`${baseUrl}${path}`))
    );

  return { baseUrl, signIn, mintAccessToken, postMcp, getDiscovery };
});
