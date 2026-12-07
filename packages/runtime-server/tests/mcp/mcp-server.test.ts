import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { generateUuid, Transaction, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import {
  DateTime,
  Effect,
  Layer,
  Logger,
  Redacted,
  Ref,
  References,
  Schema,
} from "effect";
import { McpProtocol, McpServer, McpTest } from "effect/ai";
import { HttpClient, HttpClientResponse, HttpRouter } from "effect/http";

import {
  BetterAuth,
  mcpResources,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";
import type { McpResource } from "#auth";
import { statelessCapabilitiesLayer } from "#execution";
import type { WorkspaceExecutionDependencies } from "#execution";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { wellKnownRouterLayer } from "../../src/http/routes/well-known.ts";
import { resolveAuthenticatedMcpActor } from "../../src/mcp/mcp-auth.ts";
import { mcpRouterLayer } from "../../src/mcp/mcp-router.ts";
import {
  mcpToolRequirements,
  mcpToolsRegistrationsLayer,
} from "../../src/mcp/mcp-tools.ts";
import { RequestedMcpResource } from "../../src/mcp/requested-mcp-resource.ts";
import {
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const mcpCapabilitiesLayer = statelessCapabilitiesLayer.pipe(
  Layer.provide(pgliteRuntimeTestLayer)
);

const makeTestClient = Effect.fnUntraced(function* (
  payload: {
    readonly sub: string;
    readonly [oauthWorkspaceIdClaim]: string;
    readonly client_id: string;
    readonly scope: string;
  },
  mcpResource: McpResource
) {
  const actor = yield* resolveAuthenticatedMcpActor(payload, mcpResource).pipe(
    Effect.provide(WorkspaceActorResolver.layer)
  );

  const actorMiddleware = McpServer.middleware<{
    provides: WorkspaceActor | RequestedMcpResource;
  }>()((effect) =>
    effect.pipe(
      Effect.provideService(WorkspaceActor, actor),
      Effect.provideService(RequestedMcpResource, mcpResource)
    )
  );

  return yield* McpTest.makeClient(
    mcpToolsRegistrationsLayer.pipe(Layer.provide(actorMiddleware.layer)),
    {
      protocols: [McpProtocol.v2026_07_28],
    }
  );
});

const McpToolErrorContent = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  hint: Schema.optionalKey(Schema.String),
});

const decodeToolErrorContent = (content: ReadonlyArray<unknown>) =>
  Schema.decodeUnknownEffect(
    Schema.Tuple([
      Schema.Struct({
        type: Schema.Literal("text"),
        text: Schema.fromJsonString(McpToolErrorContent),
      }),
    ])
  )(content).pipe(Effect.map(([part]) => part.text));

const webAppOrigin = "https://app.recount.test";
const clientId = "https://client.example/oauth-client.json";
const redirectUri = "https://client.example/callback";

const RedirectBody = Schema.Struct({ url: Schema.NonEmptyString });

const AccessTokenBody = Schema.Struct({ access_token: Schema.NonEmptyString });

const readJson = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

/** Serves `/mcp`, `/mcp/readonly` and discovery through a real Better Auth on the test database. */
const makeHttpMcpServer = Effect.fnUntraced(function* () {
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
          client_id: clientId,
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
    WorkspaceExecutionDependencies | WorkspaceActorResolver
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

  const signIn = Effect.fnUntraced(function* (member: SeededWorkspaceMember) {
    yield* authHandle(
      new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({ email: member.user.email, type: "sign-in" }),
      })
    );

    const signInResponse = yield* authHandle(
      new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: member.user.email,
          otp: yield* Ref.get(otpRef),
        }),
      })
    );

    yield* database.drizzle
      .update(sessionsTable)
      .set({ lastActiveWorkspaceId: member.actor.workspaceId })
      .where(eq(sessionsTable.userId, member.user.id))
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
    authUrl.searchParams.set("client_id", clientId);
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
          client_id: clientId,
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
        readonly arguments: Record<string, never>;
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

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

const responseText = (response: globalThis.Response) =>
  Effect.promise(async () => await response.text());

describe("Recount MCP server", () => {
  it("derives the smallest OAuth scope for each tool", () => {
    expect(mcpToolRequirements.list_project_burns.oauthScope).toBe("read");
    expect(mcpToolRequirements.create_time_entry.oauthScope).toBe("write");
  });

  it.effect("grants no permissions to a token without a scope claim", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const actor = yield* resolveAuthenticatedMcpActor(
        {
          sub: owner.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          client_id: clientId,
        },
        mcpResources.mcp
      ).pipe(Effect.provide(WorkspaceActorResolver.layer));

      expect(actor.permissions.size).toBe(0);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a token without a client_id claim", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const error = yield* resolveAuthenticatedMcpActor(
        {
          sub: member.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read",
        },
        mcpResources.mcp
      ).pipe(Effect.provide(WorkspaceActorResolver.layer), Effect.flip);

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("caps a write grant to read at /mcp/readonly", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const actor = yield* resolveAuthenticatedMcpActor(
        {
          sub: member.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          client_id: clientId,
          scope: "openid read write",
        },
        mcpResources.readonlyMcp
      ).pipe(Effect.provide(WorkspaceActorResolver.layer));

      expect(actor.grantedOauthScopes).toStrictEqual(["read"]);
      expect(actor.oauthClientId).toBe(clientId);
      expect(actor.permissions.has("time-entry:read-own")).toBe(true);
      expect(actor.permissions.has("time-entry:write-own")).toBe(false);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lists the tools that the live Workspace Role and the resource allow, whatever the grant",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const regularMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const listToolNames = Effect.fnUntraced(function* (
          member: SeededWorkspaceMember,
          scope: string,
          mcpResource: McpResource
        ) {
          const client = yield* makeTestClient(
            {
              sub: member.user.id,
              [oauthWorkspaceIdClaim]: workspace.id,
              client_id: clientId,
              scope,
            },
            mcpResource
          );

          const { tools } = yield* client.listTools();

          return tools.map((tool) => tool.name);
        });

        expect(
          yield* listToolNames(adminMember, "read", mcpResources.mcp)
        ).toStrictEqual([
          "list_projects",
          "list_clients",
          "list_activities",
          "list_workspace_members",
          "list_time_entries",
          "create_time_entry",
          "update_time_entry",
          "list_spends",
          "list_project_burns",
        ]);

        expect(
          yield* listToolNames(regularMember, "read", mcpResources.mcp)
        ).toStrictEqual([
          "list_projects",
          "list_clients",
          "list_activities",
          "list_workspace_members",
          "list_time_entries",
          "create_time_entry",
          "update_time_entry",
        ]);

        expect(
          yield* listToolNames(
            adminMember,
            "read write",
            mcpResources.readonlyMcp
          )
        ).toStrictEqual([
          "list_projects",
          "list_clients",
          "list_activities",
          "list_workspace_members",
          "list_time_entries",
          "list_spends",
          "list_project_burns",
        ]);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "decodes ISO 8601 time arguments, returns typed Time Entries, and returns rejections as tool errors with a code and a hint",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          {
            sub: member.user.id,
            [oauthWorkspaceIdClaim]: workspace.id,
            client_id: clientId,
            scope: "write",
          },
          mcpResources.mcp
        );

        const created = yield* client.callTool({
          name: "create_time_entry",
          arguments: {
            interval: {
              start: "2026-10-09T09:00:00.000Z",
              end: "2026-10-09T10:00:00.000Z",
            },
            notes: "MCP integration test",
          },
        });

        expect(created.isError).toBe(false);
        expect(created.structuredContent).toMatchObject({
          notes: "MCP integration test",
        });

        const listed = yield* client.callTool({
          name: "list_time_entries",
          arguments: {
            start: "2026-10-09T00:00:00.000Z",
            end: "2026-10-10T00:00:00.000Z",
          },
        });

        expect(listed.isError).toBe(false);
        expect(listed.structuredContent).toMatchObject([
          {
            notes: "MCP integration test",
          },
        ]);

        const missingUpdate = yield* client.callTool({
          name: "update_time_entry",
          arguments: {
            timeEntryId: generateUuid(),
            patch: {},
          },
        });

        expect(missingUpdate.isError).toBe(true);
        expect(
          yield* decodeToolErrorContent(missingUpdate.content)
        ).toStrictEqual({
          code: "time_entry_not_found",
          message: "None of your Time Entries has this timeEntryId.",
          hint: "Call list_time_entries with a range that contains the Time Entry to find its timeEntryId.",
        });

        const missingProject = yield* client.callTool({
          name: "create_time_entry",
          arguments: {
            interval: {
              start: "2026-10-09T11:00:00.000Z",
              end: "2026-10-09T12:00:00.000Z",
            },
            projectId: generateUuid(),
          },
        });

        expect(missingProject.isError).toBe(true);
        expect(
          yield* decodeToolErrorContent(missingProject.content)
        ).toMatchObject({
          code: "project_not_found",
          hint: "Call list_projects to find the projectId.",
        });
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "applies a write once per member and idempotencyKey, refuses other key formats, and logs conflicts with the OAuth client",
    () => {
      const warningAnnotations: Array<
        (typeof References.CurrentLogAnnotations)["Service"]
      > = [];

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          {
            sub: member.user.id,
            [oauthWorkspaceIdClaim]: workspace.id,
            client_id: clientId,
            scope: "write",
          },
          mcpResources.mcp
        );

        const idempotencyKey = generateUuid();

        const createTimeEntry = (notes: string) =>
          client.callTool({
            name: "create_time_entry",
            arguments: {
              interval: {
                start: "2026-10-09T09:00:00.000Z",
                end: "2026-10-09T10:00:00.000Z",
              },
              notes,
              idempotencyKey,
            },
          });

        const created = yield* createTimeEntry("First delivery");
        const retried = yield* createTimeEntry("First delivery");
        const changedRetry = yield* createTimeEntry("Changed arguments");

        expect(created.isError).toBe(false);
        expect(retried.structuredContent).toStrictEqual(
          created.structuredContent
        );
        expect(changedRetry.structuredContent).toStrictEqual(
          created.structuredContent
        );

        const listed = yield* client.callTool({
          name: "list_time_entries",
          arguments: {
            start: "2026-10-09T00:00:00.000Z",
            end: "2026-10-10T00:00:00.000Z",
          },
        });

        expect(listed.structuredContent).toHaveLength(1);

        const conflicting = yield* client.callTool({
          name: "update_time_entry",
          arguments: {
            timeEntryId: generateUuid(),
            patch: {},
            idempotencyKey,
          },
        });

        expect(conflicting.isError).toBe(true);
        expect(
          yield* decodeToolErrorContent(conflicting.content)
        ).toMatchObject({ code: "idempotency_key_reused" });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherClient = yield* makeTestClient(
          {
            sub: otherMember.user.id,
            [oauthWorkspaceIdClaim]: workspace.id,
            client_id: clientId,
            scope: "write",
          },
          mcpResources.mcp
        );

        const otherMemberCreated = yield* otherClient.callTool({
          name: "create_time_entry",
          arguments: {
            interval: {
              start: "2026-10-09T09:00:00.000Z",
              end: "2026-10-09T10:00:00.000Z",
            },
            notes: "First delivery",
            idempotencyKey,
          },
        });

        expect(otherMemberCreated.isError).toBe(true);
        expect(
          yield* decodeToolErrorContent(otherMemberCreated.content)
        ).toMatchObject({ code: "idempotency_key_reused" });

        const uuidV4Key = yield* client.callTool({
          name: "create_time_entry",
          arguments: {
            interval: {
              start: "2026-10-09T09:00:00.000Z",
              end: "2026-10-09T10:00:00.000Z",
            },
            idempotencyKey: "0b7e2f0e-4c1a-4f2b-9d3e-8a6b5c4d3e2f",
          },
        });

        expect(uuidV4Key.isError).toBe(true);
        expect(JSON.stringify(uuidV4Key.content)).toContain(
          "Expected a UUID v7"
        );
        expect(warningAnnotations).toContainEqual(
          expect.objectContaining({ idempotencyKey, oauthClientId: clientId })
        );
      }).pipe(
        Effect.scoped,
        Effect.provide([
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer),
          Logger.layer(
            [
              Logger.make(({ logLevel, fiber }) => {
                if (logLevel === "Warn") {
                  warningAnnotations.push(
                    fiber.getRef(References.CurrentLogAnnotations)
                  );
                }
              }),
            ],
            { mergeWithExisting: false }
          ),
        ])
      );
    }
  );

  it.effect(
    "prevents an Admin with the write OAuth scope from editing another member's Time Entry",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherEntry = yield* seedTimeEntry({
          member: otherMember,
          interval: {
            start: DateTime.makeUnsafe("2026-10-09T09:00:00Z"),
            end: DateTime.makeUnsafe("2026-10-09T10:00:00Z"),
          },
        });

        const client = yield* makeTestClient(
          {
            sub: adminMember.user.id,
            [oauthWorkspaceIdClaim]: workspace.id,
            client_id: clientId,
            scope: "read write",
          },
          mcpResources.mcp
        );

        const updateResult = yield* client.callTool({
          name: "update_time_entry",
          arguments: {
            timeEntryId: otherEntry.id,
            patch: { notes: "Should be refused" },
          },
        });

        expect(updateResult.isError).toBe(true);
        expect(
          yield* decodeToolErrorContent(updateResult.content)
        ).toMatchObject({ code: "time_entry_not_found" });
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "answers /mcp with RFC 9728 challenges, step-up only for grant denials, and live deactivation checks",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const regularMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const server = yield* makeHttpMcpServer();
        const adminSession = yield* server.signIn(admin);

        const readToken = yield* server.mintAccessToken({
          cookie: adminSession.cookie,
          scope: "openid read",
          resource: `${server.baseUrl}/mcp`,
        });

        const unauthenticated = yield* server.postMcp(
          mcpResources.mcp,
          { id: 1, method: "tools/list" },
          {}
        );

        expect(unauthenticated.status).toBe(401);
        expect(unauthenticated.headers.get("www-authenticate")).toContain(
          `resource_metadata="${server.baseUrl}/.well-known/oauth-protected-resource/mcp"`
        );

        const listed = yield* server.postMcp(
          mcpResources.mcp,
          { id: 2, method: "tools/list" },
          bearer(readToken)
        );

        expect(listed.status).toBe(200);
        expect(yield* responseText(listed)).toContain("create_time_entry");

        const stepUp = yield* server.postMcp(
          mcpResources.mcp,
          {
            id: 3,
            method: "tools/call",
            params: { name: "create_time_entry", arguments: {} },
          },
          bearer(readToken)
        );

        expect(stepUp.status).toBe(403);
        const stepUpHeader = stepUp.headers.get("www-authenticate") ?? "";
        expect(stepUpHeader).toContain('error="insufficient_scope"');
        expect(stepUpHeader).toContain('scope="write"');
        expect(stepUpHeader).toContain(
          `resource_metadata="${server.baseUrl}/.well-known/oauth-protected-resource/mcp"`
        );

        const memberSession = yield* server.signIn(regularMember);

        const memberWriteToken = yield* server.mintAccessToken({
          cookie: memberSession.cookie,
          scope: "openid write",
          resource: `${server.baseUrl}/mcp`,
        });

        const writeCoversRead = yield* server.postMcp(
          mcpResources.mcp,
          {
            id: 4,
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          bearer(memberWriteToken)
        );

        expect(writeCoversRead.status).toBe(200);
        expect(yield* responseText(writeCoversRead)).toContain(
          '"isError":false'
        );

        const roleDenied = yield* server.postMcp(
          mcpResources.mcp,
          {
            id: 5,
            method: "tools/call",
            params: { name: "list_spends", arguments: {} },
          },
          bearer(memberWriteToken)
        );

        expect(roleDenied.status).toBe(200);
        expect(roleDenied.headers.get("www-authenticate")).toBeNull();
        expect(yield* responseText(roleDenied)).toContain("not found");

        yield* transaction.withTransaction(workspace.id)(
          database.drizzle
            .update(workspaceMembersTable)
            .set({ status: "inactive", role: null })
            .where(eq(workspaceMembersTable.id, admin.activeWorkspaceMember.id))
            .execute()
        );

        const deactivated = yield* server.postMcp(
          mcpResources.mcp,
          { id: 6, method: "tools/list" },
          bearer(readToken)
        );

        expect(deactivated.status).toBe(403);
        expect(yield* responseText(deactivated)).toContain("-32001");
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "accepts only OAuth access tokens issued for the requested resource",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const server = yield* makeHttpMcpServer();
        const session = yield* server.signIn(admin);

        const readonlyToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read",
          resource: `${server.baseUrl}/mcp/readonly`,
        });

        const mcpToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read",
          resource: `${server.baseUrl}/mcp`,
        });

        const toolsList = { id: 1, method: "tools/list" };

        const refused = [
          yield* server.postMcp(
            mcpResources.mcp,
            toolsList,
            bearer(readonlyToken)
          ),
          yield* server.postMcp(
            mcpResources.readonlyMcp,
            toolsList,
            bearer(mcpToken)
          ),
          yield* server.postMcp(mcpResources.mcp, toolsList, {
            cookie: session.cookie,
          }),
          yield* server.postMcp(
            mcpResources.mcp,
            toolsList,
            bearer(session.sessionToken)
          ),
        ];

        expect(session.sessionToken).not.toBe("");
        expect(refused.map((response) => response.status)).toStrictEqual([
          401, 401, 401, 401,
        ]);
        expect(refused[1]?.headers.get("www-authenticate")).toContain(
          `resource_metadata="${server.baseUrl}/.well-known/oauth-protected-resource/mcp/readonly"`
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "caps every grant at /mcp/readonly to read and advertises only read",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const server = yield* makeHttpMcpServer();
        const session = yield* server.signIn(admin);

        const metadata = yield* server.getDiscovery(
          "/.well-known/oauth-protected-resource/mcp/readonly"
        );

        expect(metadata.status).toBe(200);
        expect(
          yield* readJson(
            metadata,
            Schema.Struct({
              resource: Schema.String,
              scopes_supported: Schema.Array(Schema.String),
            })
          )
        ).toStrictEqual({
          resource: `${server.baseUrl}/mcp/readonly`,
          scopes_supported: ["read"],
        });

        const writeToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read write",
          resource: `${server.baseUrl}/mcp/readonly`,
        });

        const listed = yield* server.postMcp(
          mcpResources.readonlyMcp,
          { id: 1, method: "tools/list" },
          bearer(writeToken)
        );

        const listedText = yield* responseText(listed);

        expect(listed.status).toBe(200);
        expect(listedText).toContain("list_project_burns");
        expect(listedText).not.toContain("create_time_entry");

        const writeCall = yield* server.postMcp(
          mcpResources.readonlyMcp,
          {
            id: 2,
            method: "tools/call",
            params: { name: "create_time_entry", arguments: {} },
          },
          bearer(writeToken)
        );

        expect(writeCall.status).toBe(200);
        expect(yield* responseText(writeCall)).toContain("not found");
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );
});
