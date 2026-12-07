import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { CreateProjectCommand, ProjectName } from "@recount/domain/project";
import { generateUuid, IdempotencyKey, Transaction } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import {
  HttpClient,
  HttpClientResponse,
  HttpRouter,
  HttpServer,
} from "effect/http";

import { BetterAuth, WorkspaceActorResolver } from "#auth";
import { statelessCapabilitiesLayer } from "#execution";
import { makeMcpRouterLayer } from "#mcp";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const webAppOrigin = "https://app.recount.test";
const clientId = "https://client.example/oauth-client.json";
const redirectUri = "https://client.example/callback";
const authSecret = "0123456789abcdef0123456789abcdef";

const ConsentResponse = Schema.Struct({
  redirect: Schema.Literal(true),
  url: Schema.NonEmptyString,
});

const TokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
});

const JsonRpcToolListResponse = Schema.Struct({
  result: Schema.Struct({
    tools: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        annotations: Schema.optionalKey(
          Schema.Struct({
            title: Schema.optionalKey(Schema.String),
            readOnlyHint: Schema.optionalKey(Schema.Boolean),
            destructiveHint: Schema.optionalKey(Schema.Boolean),
            idempotentHint: Schema.optionalKey(Schema.Boolean),
            openWorldHint: Schema.optionalKey(Schema.Boolean),
          })
        ),
      })
    ),
  }),
});

const JsonRpcToolCallResponse = Schema.Struct({
  result: Schema.Struct({
    isError: Schema.optionalKey(Schema.Boolean),
    content: Schema.Array(
      Schema.Struct({
        type: Schema.Literal("text"),
        text: Schema.String,
      })
    ),
  }),
});

const McpErrorPayload = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  hint: Schema.optionalKey(Schema.String),
});

const decodeJsonResponse = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

const sha256Base64Url = (input: string) =>
  Effect.promise(async () => {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(input)
    );

    return Buffer.from(digest).toString("base64url");
  });

const makeCimdHttpClient = () =>
  HttpClient.make((request) => {
    if (request.url === clientId) {
      const body = JSON.stringify({
        client_id: clientId,
        client_name: "Example MCP Client",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      });

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        )
      );
    }

    return Effect.die(new Error(`Unexpected outbound URL: ${request.url}`));
  });

const makeMcpTestHarness = Effect.fnUntraced(function* (options?: {
  readonly role?: "admin" | "member" | "owner";
  readonly allowRateLimit?: boolean;
}) {
  const baseUrl = `https://api-${generateUuid()}.recount.test`;
  const database = yield* Database;
  const workspace = yield* seedWorkspace();

  const workspaceMember = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: options?.role ?? "admin",
  });

  const otpRef = yield* Ref.make("");

  const testMailer = Mailer.of({
    ...unexpectedMailer,
    sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
  });

  const allowRateLimit = options?.allowRateLimit ?? true;

  const rateLimitsLayer = Layer.succeed(
    RateLimits,
    RateLimits.of({
      allows: () => Effect.succeed(allowRateLimit),
    })
  );

  const cimdHttpClientLayer = Layer.succeed(
    HttpClient.HttpClient,
    makeCimdHttpClient()
  );

  const baseTestContext =
    yield* Effect.context<Layer.Success<typeof pgliteRuntimeTestLayer>>();

  const testServicesLayer = Layer.mergeAll(
    Layer.succeedContext(baseTestContext),
    Layer.succeed(Mailer, testMailer),
    cimdHttpClientLayer,
    rateLimitsLayer
  );

  const authLayer = BetterAuth.layer({
    secret: Redacted.make(authSecret),
    baseUrl,
    webAppOrigin,
    trustedOrigins: [webAppOrigin],
  }).pipe(Layer.provide(WorkspaceActorResolver.layer));

  const sharedContext = yield* Layer.build(
    Layer.mergeAll(
      authLayer,
      WorkspaceActorResolver.layer,
      statelessCapabilitiesLayer,
      HttpServer.layerServices
    ).pipe(Layer.provideMerge(testServicesLayer))
  );

  const { handler: webHandler, dispose } = HttpRouter.toWebHandler(
    makeMcpRouterLayer({ allowedOrigins: [webAppOrigin] }).pipe(
      Layer.provide(Layer.succeedContext(sharedContext))
    )
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  const mintAccessToken = Effect.fnUntraced(function* (scope: string) {
    return yield* Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;

      const handleAuth = (req: Request) =>
        betterAuth.use(async (client) => await client.handler(req));

      const sendOtpRes = yield* handleAuth(
        new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: webAppOrigin,
          },
          body: JSON.stringify({
            email: workspaceMember.user.email,
            type: "sign-in",
          }),
        })
      );

      if (sendOtpRes.status !== 200) {
        return yield* Effect.die(
          new Error(
            `Expected 200 from send-verification-otp, got ${sendOtpRes.status}`
          )
        );
      }

      const otp = yield* Ref.get(otpRef);

      const signInRes = yield* handleAuth(
        new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: webAppOrigin,
          },
          body: JSON.stringify({
            email: workspaceMember.user.email,
            otp,
          }),
        })
      );

      if (signInRes.status !== 200) {
        return yield* Effect.die(
          new Error(
            `Expected 200 from sign-in/email-otp, got ${signInRes.status}`
          )
        );
      }

      const cookieHeader = signInRes.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0] ?? "")
        .join("; ");

      yield* database.drizzle
        .update(sessionsTable)
        .set({ lastActiveWorkspaceId: workspace.id })
        .where(eq(sessionsTable.userId, workspaceMember.user.id))
        .execute();

      const codeVerifier =
        "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk-extra-entropy-12345";

      const codeChallenge = yield* sha256Base64Url(codeVerifier);

      const authUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("client_id", clientId);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("scope", scope);
      authUrl.searchParams.set("resource", `${baseUrl}/mcp`);
      authUrl.searchParams.set("state", "mcp-test-state");
      authUrl.searchParams.set("code_challenge", codeChallenge);
      authUrl.searchParams.set("code_challenge_method", "S256");

      const authRes = yield* handleAuth(
        new Request(authUrl.toString(), {
          method: "GET",
          headers: { cookie: cookieHeader },
        })
      );

      if (authRes.status !== 302) {
        const body = yield* Effect.promise(async () => await authRes.text());

        return yield* Effect.die(
          new Error(
            `Expected 302 from /oauth2/authorize, got ${authRes.status}: ${body}`
          )
        );
      }

      const consentLocation = authRes.headers.get("location") ?? "";
      const oauthQuery = new URL(consentLocation).search.slice(1);

      const consentRes = yield* handleAuth(
        new Request(`${baseUrl}/api/auth/oauth2/consent`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: cookieHeader,
            origin: webAppOrigin,
          },
          body: JSON.stringify({
            accept: true,
            scope,
            oauth_query: oauthQuery,
          }),
        })
      );

      if (consentRes.status !== 200) {
        return yield* Effect.die(
          new Error(
            `Expected 200 from /oauth2/consent, got ${consentRes.status}`
          )
        );
      }

      const consentBody = yield* decodeJsonResponse(
        consentRes,
        ConsentResponse
      );

      const code = new URL(consentBody.url).searchParams.get("code") ?? "";

      const tokenRes = yield* handleAuth(
        new Request(`${baseUrl}/api/auth/oauth2/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: redirectUri,
            client_id: clientId,
            code_verifier: codeVerifier,
            resource: `${baseUrl}/mcp`,
          }).toString(),
        })
      );

      if (tokenRes.status !== 200) {
        return yield* Effect.die(
          new Error(`Expected 200 from /oauth2/token, got ${tokenRes.status}`)
        );
      }

      const tokenBody = yield* decodeJsonResponse(tokenRes, TokenResponse);

      return tokenBody.access_token;
    }).pipe(Effect.provide(sharedContext));
  });

  const postMcp = (
    body:
      | {
          readonly method: "tools/list";
          readonly params?: Record<string, never>;
        }
      | {
          readonly method: "tools/call";
          readonly params: {
            readonly name: string;
            readonly arguments: Record<string, Schema.Json>;
          };
        },
    accessToken?: string,
    origin?: string
  ): Effect.Effect<globalThis.Response> =>
    Effect.promise(async () => {
      const toolName =
        body.method === "tools/call" ? body.params.name : undefined;

      return await webHandler(
        new Request(`${baseUrl}/mcp`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2026-07-28",
            "mcp-method": body.method,
            ...(toolName !== undefined && { "mcp-name": toolName }),
            ...(accessToken !== undefined && {
              authorization: `Bearer ${accessToken}`,
            }),
            ...(origin !== undefined && { origin }),
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: body.method,
            params: {
              _meta: {
                "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                "io.modelcontextprotocol/clientCapabilities": {},
              },
              ...body.params,
            },
          }),
        })
      );
    });

  return {
    baseUrl,
    workspace,
    workspaceMember,
    mintAccessToken,
    postMcp,
  };
});

describe("MCP server", () => {
  it.effect(
    "challenges unauthenticated requests with 401, checks Origin, and lists annotated tools for valid tokens",
    () =>
      Effect.gen(function* () {
        const { baseUrl, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness();

        const unauthRes = yield* postMcp({ method: "tools/list", params: {} });
        expect(unauthRes.status).toBe(401);

        const wwwAuth = unauthRes.headers.get("www-authenticate") ?? "";
        expect(wwwAuth).toContain("Bearer");
        expect(wwwAuth).toContain(
          `${baseUrl}/.well-known/oauth-protected-resource/mcp`
        );

        const token = yield* mintAccessToken("openid read");

        const badOriginRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          "https://evil.example"
        );

        expect(badOriginRes.status).toBe(403);

        const listRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          webAppOrigin
        );

        expect(listRes.status).toBe(200);

        const listBody = yield* decodeJsonResponse(
          listRes,
          JsonRpcToolListResponse
        );

        const byName = new Map(
          listBody.result.tools.map((tool) => [tool.name, tool])
        );

        expect(byName.has("get_billing")).toBe(true);
        expect(byName.get("list_projects")?.annotations?.readOnlyHint).toBe(
          true
        );
        expect(byName.get("list_projects")?.annotations?.openWorldHint).toBe(
          false
        );
        expect(
          byName.get("delete_time_entry")?.annotations?.destructiveHint
        ).toBe(true);
        expect(byName.get("archive_project")?.annotations?.idempotentHint).toBe(
          true
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "enforces read/write OAuth scopes with 403 insufficient_scope and executes reads and idempotent writes",
    () =>
      Effect.gen(function* () {
        const { workspaceMember, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness({ role: "admin" });

        const seededProject = yield* dispatchAsWorkspaceMember(workspaceMember)(
          yield* CreateProjectCommand.makeEffect({
            name: ProjectName.make("Acme Website"),
          }).pipe(Effect.orDie)
        );

        const readToken = yield* mintAccessToken("openid read");

        // Read succeeds with read scope
        const readProjectsRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          readToken
        );

        expect(readProjectsRes.status).toBe(200);

        const readProjectsBody = yield* decodeJsonResponse(
          readProjectsRes,
          JsonRpcToolCallResponse
        );

        expect(readProjectsBody.result.isError).not.toBe(true);
        expect(readProjectsBody.result.content[0]?.text).toContain(
          seededProject.id
        );

        // Write with read-only token triggers 403 insufficient_scope for step-up
        const stepUpRes = yield* postMcp(
          {
            method: "tools/call",
            params: {
              name: "create_time_entry",
              arguments: {
                projectId: seededProject.id,
                interval: {
                  start: "2026-06-01T09:00:00.000Z",
                  end: "2026-06-01T10:30:00.000Z",
                },
                notes: "Landing page work",
              },
            },
          },
          readToken
        );

        expect(stepUpRes.status).toBe(403);
        const stepUpHeader = stepUpRes.headers.get("www-authenticate") ?? "";
        expect(stepUpHeader).toContain('error="insufficient_scope"');
        expect(stepUpHeader).toContain('scope="write"');

        // With write scope (which implies read), reads and idempotent writes both succeed
        const writeToken = yield* mintAccessToken("openid write");

        const writeReadsProjectsRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          writeToken
        );

        expect(writeReadsProjectsRes.status).toBe(200);

        const idempotencyKey = IdempotencyKey.make(generateUuid());

        const createArgs = {
          projectId: seededProject.id,
          interval: {
            start: "2026-06-01T09:00:00.000Z",
            end: "2026-06-01T10:30:00.000Z",
          },
          notes: "Landing page work",
          idempotencyKey,
        };

        const firstCreateRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "create_time_entry", arguments: createArgs },
          },
          writeToken
        );

        const secondCreateRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "create_time_entry", arguments: createArgs },
          },
          writeToken
        );

        expect(firstCreateRes.status).toBe(200);
        expect(secondCreateRes.status).toBe(200);

        const firstBody = yield* decodeJsonResponse(
          firstCreateRes,
          JsonRpcToolCallResponse
        );

        const secondBody = yield* decodeJsonResponse(
          secondCreateRes,
          JsonRpcToolCallResponse
        );

        expect(firstBody.result.isError).not.toBe(true);
        expect(secondBody.result.content[0]?.text).toBe(
          firstBody.result.content[0]?.text
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "hides admin tools from member roles, maps domain errors, and blocks deactivated members",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;

        const { workspace, workspaceMember, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness({ role: "member" });

        const token = yield* mintAccessToken("openid read write");

        const memberListRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token
        );

        expect(memberListRes.status).toBe(200);

        const memberListBody = yield* decodeJsonResponse(
          memberListRes,
          JsonRpcToolListResponse
        );

        const memberToolNames = new Set(
          memberListBody.result.tools.map((tool) => tool.name)
        );

        expect(memberToolNames.has("list_projects")).toBe(true);
        expect(memberToolNames.has("create_time_entry")).toBe(true);
        expect(memberToolNames.has("get_billing")).toBe(false);
        expect(memberToolNames.has("create_project")).toBe(false);

        const billingRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "get_billing", arguments: {} },
          },
          token
        );

        const billingText = yield* Effect.promise(
          async () => await billingRes.text()
        );

        expect(billingText).toContain('"error"');

        // Domain error maps to structured McpToolError
        const missingProjectRes = yield* postMcp(
          {
            method: "tools/call",
            params: {
              name: "get_project",
              arguments: { projectId: generateUuid() },
            },
          },
          token
        );

        expect(missingProjectRes.status).toBe(200);

        const missingProjectBody = yield* decodeJsonResponse(
          missingProjectRes,
          JsonRpcToolCallResponse
        );

        expect(missingProjectBody.result.isError).toBe(true);

        const missingProjectError = yield* Schema.decodeEffect(
          Schema.fromJsonString(McpErrorPayload)
        )(missingProjectBody.result.content[0]?.text ?? "");

        expect(missingProjectError.code).toBe("project_not_found");

        // Deactivate member -> immediate 403 even with unexpired JWT
        yield* transaction.withTransaction(workspace.id)(
          database.drizzle
            .update(workspaceMembersTable)
            .set({ status: "inactive", role: null })
            .where(
              eq(
                workspaceMembersTable.id,
                workspaceMember.activeWorkspaceMember.id
              )
            )
            .execute()
        );

        const revokedRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          token
        );

        expect(revokedRes.status).toBe(403);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns rate_limited tool error when mcpCall rate limit denies",
    () =>
      Effect.gen(function* () {
        const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
          allowRateLimit: false,
        });

        const token = yield* mintAccessToken("openid read");

        const res = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          token
        );

        expect(res.status).toBe(200);
        const body = yield* decodeJsonResponse(res, JsonRpcToolCallResponse);
        expect(body.result.isError).toBe(true);

        const error = yield* Schema.decodeEffect(
          Schema.fromJsonString(McpErrorPayload)
        )(body.result.content[0]?.text ?? "");

        expect(error.code).toBe("rate_limited");
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});
