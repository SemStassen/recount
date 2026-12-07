import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { generateUuid, Transaction, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Redacted, Ref, Schema } from "effect";
import { McpProtocol, McpServer, McpTest } from "effect/ai";
import { HttpClient, HttpClientResponse, HttpRouter } from "effect/http";

import {
  BetterAuth,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";
import { statelessCapabilitiesLayer } from "#execution";
import type { WorkspaceExecutionDependencies } from "#execution";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { resolveAuthenticatedMcpActor } from "../../src/mcp/mcp-auth.ts";
import { mcpRouterLayer } from "../../src/mcp/mcp-router.ts";
import { mcpToolsRegistrationsLayer } from "../../src/mcp/mcp-tools.ts";
import {
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const mcpCapabilitiesLayer = statelessCapabilitiesLayer.pipe(
  Layer.provide(pgliteRuntimeTestLayer)
);

const makeTestClient = Effect.fnUntraced(function* (payload: {
  readonly sub: string;
  readonly [oauthWorkspaceIdClaim]: string;
  readonly scope: string;
}) {
  const actor = yield* resolveAuthenticatedMcpActor(payload).pipe(
    Effect.provide(WorkspaceActorResolver.layer)
  );

  const actorMiddleware = McpServer.middleware<{
    provides: WorkspaceActor;
  }>()((effect) => Effect.provideService(effect, WorkspaceActor, actor));

  return yield* McpTest.makeClient(
    mcpToolsRegistrationsLayer.pipe(Layer.provide(actorMiddleware.layer)),
    {
      protocols: [McpProtocol.v2026_07_28],
    }
  );
});

describe("Recount MCP server", () => {
  it.effect(
    "filters tools/list by granted OAuth scopes and live Workspace Role",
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

        const adminReadClient = yield* makeTestClient({
          sub: adminMember.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read",
        });

        const adminReadTools = yield* adminReadClient.listTools();

        expect(adminReadTools.tools.map((tool) => tool.name)).toStrictEqual([
          "list_projects",
          "list_clients",
          "list_activities",
          "list_workspace_members",
          "list_time_entries",
          "list_spends",
          "list_project_burns",
        ]);

        const adminReadWriteClient = yield* makeTestClient({
          sub: adminMember.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read write",
        });

        const adminReadWriteTools = yield* adminReadWriteClient.listTools();

        expect(adminReadWriteTools.tools.map((tool) => tool.name)).toContain(
          "create_time_entry"
        );
        expect(adminReadWriteTools.tools.map((tool) => tool.name)).toContain(
          "list_project_burns"
        );

        const memberReadClient = yield* makeTestClient({
          sub: regularMember.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read",
        });

        const memberTools = yield* memberReadClient.listTools();

        // Live Workspace Role "member" cannot read budgets or spends even with the read scope.
        expect(memberTools.tools.map((tool) => tool.name)).toStrictEqual([
          "list_projects",
          "list_clients",
          "list_activities",
          "list_workspace_members",
          "list_time_entries",
        ]);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect("matches the committed tool contract snapshot", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const adminMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "admin",
      });

      const client = yield* makeTestClient({
        sub: adminMember.user.id,
        [oauthWorkspaceIdClaim]: workspace.id,
        scope: "read write",
      });

      const { tools } = yield* client.listTools();

      const contract = tools
        .toSorted((left, right) => left.name.localeCompare(right.name))
        .map((tool) => ({
          name: tool.name,
          description: tool.description,
          annotations: tool.annotations,
          inputSchema: tool.inputSchema,
          outputSchema: tool.outputSchema,
        }));

      yield* Effect.promise(async () => {
        await expect(
          `${JSON.stringify(contract, null, 2)}\n`
        ).toMatchFileSnapshot("./snapshots/tools.snapshot.json");
      });
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer))
    )
  );

  it.effect(
    "decodes ISO 8601 time arguments, returns typed TimeEntry outputs, and unwraps GroupNotAppliedError rejections",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient({
          sub: member.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read write",
        });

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

        // Deleting a non-existent Time Entry unwraps GroupNotAppliedError into TimeEntryNotFoundError.
        const missingDelete = yield* client.callTool({
          name: "delete_time_entry",
          arguments: {
            timeEntryId: generateUuid(),
          },
        });

        expect(missingDelete.isError).toBe(true);
        expect(JSON.stringify(missingDelete.content)).toContain(
          "TimeEntryNotFoundError"
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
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

        const client = yield* makeTestClient({
          sub: adminMember.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read write",
        });

        const updateResult = yield* client.callTool({
          name: "update_time_entry",
          arguments: {
            timeEntryId: otherEntry.id,
            patch: { notes: "Should be refused" },
          },
        });

        expect(updateResult.isError).toBe(true);
        expect(JSON.stringify(updateResult.content)).toContain(
          "time-entry/TimeEntryNotFoundError"
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );

  it.effect(
    "protects HTTP /mcp with RFC 9728 challenges, step-up scope errors, and live deactivation checks",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const otpRef = yield* Ref.make("");

        const testMailer = Mailer.of({
          ...unexpectedMailer,
          sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
        });

        const clientId = "https://client.example/oauth-client.json";
        const redirectUri = "https://client.example/callback";
        const baseUrl = "https://api.recount.test";
        const webAppOrigin = "https://app.recount.test";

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

        // Mint a real read-only OAuth access token via Better Auth on the same database
        const { accessToken, handler } = yield* Effect.gen(function* () {
          const betterAuth = yield* BetterAuth;

          const authHandle = (req: Request) =>
            betterAuth.use(async (client) => await client.handler(req));

          yield* authHandle(
            new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: webAppOrigin,
              },
              body: JSON.stringify({
                email: member.user.email,
                type: "sign-in",
              }),
            })
          );

          const otp = yield* Ref.get(otpRef);

          const signInRes = yield* authHandle(
            new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: webAppOrigin,
              },
              body: JSON.stringify({ email: member.user.email, otp }),
            })
          );

          const cookie = signInRes.headers
            .getSetCookie()
            .map((part) => part.split(";")[0])
            .join("; ");

          yield* database.drizzle
            .update(sessionsTable)
            .set({ lastActiveWorkspaceId: workspace.id })
            .where(eq(sessionsTable.userId, member.user.id))
            .execute();

          const codeVerifier = "0123456789abcdef0123456789abcdef0123456789abc";

          const digest = yield* Effect.promise(
            async () =>
              await globalThis.crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(codeVerifier)
              )
          );

          const codeChallenge = Buffer.from(digest).toString("base64url");

          const authUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
          authUrl.searchParams.set("response_type", "code");
          authUrl.searchParams.set("client_id", clientId);
          authUrl.searchParams.set("redirect_uri", redirectUri);
          authUrl.searchParams.set("scope", "openid read");
          authUrl.searchParams.set("resource", `${baseUrl}/mcp`);
          authUrl.searchParams.set("code_challenge", codeChallenge);
          authUrl.searchParams.set("code_challenge_method", "S256");

          const authorizeRes = yield* authHandle(
            new Request(authUrl, { headers: { cookie } })
          );

          const consentLocation = new URL(
            authorizeRes.headers.get("location") ?? ""
          );

          const consentRes = yield* authHandle(
            new Request(`${baseUrl}/api/auth/oauth2/consent`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                cookie,
                origin: webAppOrigin,
              },
              body: JSON.stringify({
                accept: true,
                scope: "openid read",
                oauth_query: consentLocation.search.slice(1),
              }),
            })
          );

          const consentBody = yield* Effect.promise(
            async () => await consentRes.text()
          ).pipe(
            Effect.flatMap(
              Schema.decodeEffect(
                Schema.fromJsonString(
                  Schema.Struct({ url: Schema.NonEmptyString })
                )
              )
            )
          );

          const code = new URL(consentBody.url).searchParams.get("code") ?? "";

          const tokenRes = yield* authHandle(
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
              }),
            })
          );

          const tokenBody = yield* Effect.promise(
            async () => await tokenRes.text()
          ).pipe(
            Effect.flatMap(
              Schema.decodeEffect(
                Schema.fromJsonString(
                  Schema.Struct({ access_token: Schema.NonEmptyString })
                )
              )
            )
          );

          const mcpLayer = mcpRouterLayer.pipe(
            Layer.provide(Layer.succeed(BetterAuth, betterAuth)),
            Layer.provide(Layer.succeedContext(runtimeContext))
          );

          const web = yield* Effect.acquireRelease(
            Effect.sync(() =>
              HttpRouter.toWebHandler(mcpLayer, { disableLogger: true })
            ),
            ({ dispose }) =>
              Effect.promise(async () => {
                await dispose();
              })
          );

          return {
            accessToken: tokenBody.access_token,
            handler: web.handler,
          };
        }).pipe(Effect.provide(authLayer));

        const postMcp = (
          body: {
            readonly jsonrpc: "2.0";
            readonly id: number;
            readonly method: string;
            readonly params?: {
              readonly name: string;
              readonly arguments: Record<string, never>;
            };
          },
          token?: string
        ) =>
          Effect.promise(
            async () =>
              await handler(
                new Request(`${baseUrl}/mcp`, {
                  method: "POST",
                  headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    "mcp-protocol-version": "2026-07-28",
                    "mcp-method": body.method,
                    ...(body.params !== undefined && {
                      "mcp-name": body.params.name,
                    }),
                    ...(token !== undefined && {
                      authorization: `Bearer ${token}`,
                    }),
                  },
                  body: JSON.stringify({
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

        // 1. Unauthenticated request receives 401 with RFC 9728 resource_metadata
        const unauthRes = yield* postMcp({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
        });

        expect(unauthRes.status).toBe(401);
        expect(unauthRes.headers.get("www-authenticate")).toContain(
          "resource_metadata="
        );

        // 2. Authenticated read-only token succeeds on tools/list
        const listRes = yield* postMcp(
          {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/list",
          },
          accessToken
        );

        expect(listRes.status).toBe(200);

        const listText = yield* Effect.promise(
          async () => await listRes.text()
        );

        expect(listText).toContain("list_projects");
        expect(listText).not.toContain("create_time_entry");

        // 3. Read-only token calling a write tool gets 403 insufficient_scope with scope="write"
        const stepUpRes = yield* postMcp(
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: {
              name: "create_time_entry",
              arguments: {},
            },
          },
          accessToken
        );

        expect(stepUpRes.status).toBe(403);
        const stepUpHeader = stepUpRes.headers.get("www-authenticate") ?? "";
        expect(stepUpHeader).toContain('error="insufficient_scope"');
        expect(stepUpHeader).toContain('scope="write"');

        // 4. Deactivating the Workspace Member causes /mcp to return 403 JSON-RPC -32001
        yield* transaction.withTransaction(workspace.id)(
          database.drizzle
            .update(workspaceMembersTable)
            .set({ status: "inactive", role: null })
            .where(
              eq(workspaceMembersTable.id, member.activeWorkspaceMember.id)
            )
            .execute()
        );

        const deactivatedRes = yield* postMcp(
          {
            jsonrpc: "2.0",
            id: 4,
            method: "tools/list",
          },
          accessToken
        );

        expect(deactivatedRes.status).toBe(403);

        const deactivatedText = yield* Effect.promise(
          async () => await deactivatedRes.text()
        );

        expect(deactivatedText).toContain("-32001");
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer)
        )
      )
  );
});
