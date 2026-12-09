import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import { HourlyRate, HourlyRateTarget } from "@recount/domain/billing";
import { ProjectBudget } from "@recount/domain/budget";
import { makeProjectBudgetFixture } from "@recount/domain/fixtures/project-budget";
import { CreateProjectCommand, ProjectName } from "@recount/domain/project";
import { Spend, SpendTarget } from "@recount/domain/spend";
import { generateUuid, IdempotencyKey, Transaction } from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import {
  BigDecimal,
  Effect,
  ErrorReporter,
  Layer,
  Redacted,
  Ref,
  Schema,
} from "effect";
import { HttpRouter, HttpServer } from "effect/http";

import { BetterAuth, WorkspaceActorResolver } from "#auth";
import { statelessCapabilitiesLayer } from "#execution";
import { mcpHttpLayer } from "#mcp";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  decodeJsonResponse,
  makeCimdHttpClientLayer,
  makeDpopClient,
  mintOauthTokens,
} from "../harness/oauth.ts";
import type { DpopClient } from "../harness/oauth.ts";
import {
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const JsonRpcToolListResponse = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.Union([Schema.Finite, Schema.String, Schema.Null]),
  result: Schema.Struct({
    tools: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        inputSchema: Schema.Struct({
          properties: Schema.optionalKey(
            Schema.Record(Schema.String, Schema.Unknown)
          ),
          required: Schema.optionalKey(Schema.Array(Schema.String)),
        }),
        annotations: Schema.optionalKey(
          Schema.Struct({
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
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.Union([Schema.Finite, Schema.String, Schema.Null]),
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

type McpPostRequest =
  | { readonly method: "tools/list"; readonly params: Record<string, never> }
  | {
      readonly method: "tools/call";
      readonly params: {
        readonly name: string;
        readonly arguments: object;
      };
    };

const authSecret = "0123456789abcdef0123456789abcdef";
const webAppOrigin = "https://app.recount.test";
const clientId = "https://client.example/oauth-client.json";
const redirectUri = "https://client.example/callback";

const makeMcpTestHarness = Effect.fnUntraced(function* (options?: {
  readonly role?: WorkspaceRole;
  readonly rateLimitResult?: Effect.Effect<boolean>;
}) {
  const baseUrl = `https://api-${generateUuid()}.recount.test`;
  const workspace = yield* seedWorkspace();

  const workspaceMember = yield* seedUserWithWorkspaceMember({
    workspace,
    role: options?.role ?? "admin",
  });

  const otpRef = yield* Ref.make("");

  const testMailer = Mailer.of({
    ...unexpectedMailer,
    sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
  });

  const cimdHttpClientLayer = makeCimdHttpClientLayer({
    clientId,
    clientName: "Example MCP Client",
    redirectUri,
  });

  const rateLimitResult = options?.rateLimitResult ?? Effect.succeed(true);

  const rateLimitsLayer = Layer.succeed(
    RateLimits,
    RateLimits.of({ allows: () => rateLimitResult })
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
    mcpHttpLayer([webAppOrigin]).pipe(
      Layer.provide(Layer.succeedContext(sharedContext))
    )
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  const mintAccessToken = (scope: string, dpop?: DpopClient) =>
    mintOauthTokens({
      baseUrl,
      webAppOrigin,
      clientId,
      redirectUri,
      workspaceId: workspace.id,
      userId: workspaceMember.user.id,
      email: workspaceMember.user.email,
      otpRef,
      scope,
      dpop,
    }).pipe(
      Effect.map((tokens) => tokens.access_token),
      Effect.provide(sharedContext)
    );

  const postMcp = (
    body: McpPostRequest,
    token?: string,
    origin?: string,
    dpopProof?: string
  ) =>
    Effect.promise(async () => {
      const headers = new Headers({
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": body.method,
      });

      if (body.method === "tools/call") {
        headers.set("mcp-name", body.params.name);
      }

      if (token !== undefined) {
        const scheme = dpopProof === undefined ? "Bearer" : "DPoP";
        headers.set("authorization", `${scheme} ${token}`);
      }

      if (dpopProof !== undefined) {
        headers.set("dpop", dpopProof);
      }

      if (origin !== undefined) {
        headers.set("origin", origin);
      }

      return await webHandler(
        new Request(`${baseUrl}/mcp`, {
          method: "POST",
          headers,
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
    "challenges unauthenticated requests with 401 and resource_metadata",
    () =>
      Effect.gen(function* () {
        const { baseUrl, postMcp } = yield* makeMcpTestHarness();

        const res = yield* postMcp({ method: "tools/list", params: {} });

        expect(res.status).toBe(401);

        const wwwAuth = res.headers.get("www-authenticate") ?? "";
        expect(wwwAuth).toContain("Bearer");
        expect(wwwAuth).toContain(
          `${baseUrl}/.well-known/oauth-protected-resource/mcp`
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("treats prototype-property tool names as unknown tools", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness();
      const token = yield* mintAccessToken("openid read");

      for (const name of [
        "constructor",
        "toString",
        "valueOf",
        "hasOwnProperty",
        "__proto__",
      ]) {
        const request = {
          method: "tools/call" as const,
          params: { name, arguments: {} },
        };

        const unauthenticated = yield* postMcp(request);
        expect(unauthenticated.status).toBe(401);
        const authenticated = yield* postMcp(request, token);
        expect(authenticated.status).not.toBe(500);
        expect(authenticated.headers.get("www-authenticate")).toBeNull();
        expect(
          yield* Effect.promise(async () => await authenticated.text())
        ).toContain('"error"');
      }
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("does not challenge members to grant scopes for hidden tools", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
        role: "member",
      });

      const token = yield* mintAccessToken("openid read");

      const response = yield* postMcp(
        {
          method: "tools/call",
          params: {
            name: "create_project",
            arguments: { name: "Hidden project" },
          },
        },
        token
      );

      expect(response.headers.get("www-authenticate")).toBeNull();
      expect(
        yield* Effect.promise(async () => await response.text())
      ).toContain('"error"');
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "rejects untrusted Origins with 403 before OAuth and accepts trusted Origins",
    () =>
      Effect.gen(function* () {
        const { mintAccessToken, postMcp } = yield* makeMcpTestHarness();

        const unauthBadOriginRes = yield* postMcp(
          { method: "tools/list", params: {} },
          undefined,
          "https://evil.example"
        );

        expect(unauthBadOriginRes.status).toBe(403);

        const token = yield* mintAccessToken("openid read");

        const badOriginRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          "https://evil.example"
        );

        expect(badOriginRes.status).toBe(403);

        const trustedOriginRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          webAppOrigin
        );

        expect(trustedOriginRes.status).toBe(200);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("lists annotated tools for admin actors", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
        role: "admin",
      });

      const token = yield* mintAccessToken("openid read");

      const listRes = yield* postMcp(
        { method: "tools/list", params: {} },
        token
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

      for (const name of [
        "delete_time_entry",
        "delete_project",
        "delete_client",
        "delete_activity",
        "delete_spend",
      ]) {
        expect(byName.get(name)?.annotations?.idempotentHint).toBe(true);
      }

      expect(byName.get("list_projects")?.annotations?.readOnlyHint).toBe(true);
      expect(byName.get("list_projects")?.annotations?.openWorldHint).toBe(
        false
      );
      expect(
        byName.get("delete_time_entry")?.annotations?.destructiveHint
      ).toBe(true);
      expect(byName.get("archive_project")?.annotations?.idempotentHint).toBe(
        true
      );
      expect(byName.get("set_hourly_rate")?.annotations?.destructiveHint).toBe(
        true
      );
      expect(byName.get("set_hourly_rate")?.annotations?.idempotentHint).toBe(
        true
      );
      expect(
        byName.get("set_project_budget")?.annotations?.destructiveHint
      ).toBe(true);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("publishes caller inputs without generated or actor fields", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
        role: "admin",
      });

      const token = yield* mintAccessToken("openid read");

      const response = yield* postMcp(
        { method: "tools/list", params: {} },
        token
      );

      const body = yield* decodeJsonResponse(response, JsonRpcToolListResponse);

      const byName = new Map(
        body.result.tools.map((tool) => [tool.name, tool])
      );

      const createProjectInput = byName.get("create_project")?.inputSchema;
      expect(
        new Set(Object.keys(createProjectInput?.properties ?? {}))
      ).toStrictEqual(
        new Set([
          "name",
          "clientId",
          "isBillable",
          "color",
          "summary",
          "idempotencyKey",
        ])
      );
      expect(createProjectInput?.required).toStrictEqual(["name"]);

      const archiveProjectInput = byName.get("archive_project")?.inputSchema;
      expect(
        new Set(Object.keys(archiveProjectInput?.properties ?? {}))
      ).toStrictEqual(new Set(["projectId", "idempotencyKey"]));
      expect(archiveProjectInput?.required).toStrictEqual(["projectId"]);

      const createTimeEntryInput = byName.get("create_time_entry")?.inputSchema;
      expect(createTimeEntryInput?.properties).not.toHaveProperty(
        "workspaceMemberId"
      );
      expect(createTimeEntryInput?.properties).not.toHaveProperty(
        "timeEntryId"
      );
      expect(createTimeEntryInput?.required).toStrictEqual(["interval"]);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "challenges read-only tokens with 403 insufficient_scope on write calls",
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

        const readRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          readToken
        );

        expect(readRes.status).toBe(200);

        const readBody = yield* decodeJsonResponse(
          readRes,
          JsonRpcToolCallResponse
        );

        expect(readBody.result.isError).not.toBe(true);
        expect(readBody.result.content[0]?.text).toContain(seededProject.id);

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
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "allows write tokens to read and replays idempotent writes without duplicating",
    () =>
      Effect.gen(function* () {
        const { workspaceMember, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness({ role: "admin" });

        const seededProject = yield* dispatchAsWorkspaceMember(workspaceMember)(
          yield* CreateProjectCommand.makeEffect({
            name: ProjectName.make("Acme Website"),
          }).pipe(Effect.orDie)
        );

        const writeToken = yield* mintAccessToken("openid write");

        const readRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "list_projects", arguments: {} },
          },
          writeToken
        );

        expect(readRes.status).toBe(200);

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

        const firstRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "create_time_entry", arguments: createArgs },
          },
          writeToken
        );

        const secondRes = yield* postMcp(
          {
            method: "tools/call",
            params: { name: "create_time_entry", arguments: createArgs },
          },
          writeToken
        );

        expect(firstRes.status).toBe(200);
        expect(secondRes.status).toBe(200);

        const firstBody = yield* decodeJsonResponse(
          firstRes,
          JsonRpcToolCallResponse
        );

        const secondBody = yield* decodeJsonResponse(
          secondRes,
          JsonRpcToolCallResponse
        );

        expect(firstBody.result.isError).not.toBe(true);
        expect(secondBody.result.content[0]?.text).toBe(
          firstBody.result.content[0]?.text
        );

        const conflictResponse = yield* postMcp(
          {
            method: "tools/call",
            params: {
              name: "create_project",
              arguments: { name: "Different operation", idempotencyKey },
            },
          },
          writeToken
        );

        const conflict = yield* decodeJsonResponse(
          conflictResponse,
          JsonRpcToolCallResponse
        );

        expect(conflict.result.isError).toBe(true);
        expect(conflict.result.content[0]?.text).toContain(
          "idempotency_key_reused"
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "updates, unarchives and deletes through the shared Command adapter",
    () =>
      Effect.gen(function* () {
        const { workspaceMember, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness();

        const project = yield* dispatchAsWorkspaceMember(workspaceMember)(
          yield* CreateProjectCommand.makeEffect({
            name: ProjectName.make("Original project"),
          }).pipe(Effect.orDie)
        );

        const token = yield* mintAccessToken("openid write");

        const update = yield* postMcp(
          {
            method: "tools/call",
            params: {
              name: "update_project",
              arguments: {
                projectId: project.id,
                patch: { name: "Renamed project" },
              },
            },
          },
          token
        );

        const updated = yield* decodeJsonResponse(
          update,
          JsonRpcToolCallResponse
        );

        expect(updated.result.isError).not.toBe(true);
        expect(updated.result.content[0]?.text).toContain("Renamed project");

        for (const name of ["archive_project", "unarchive_project"]) {
          const response = yield* postMcp(
            {
              method: "tools/call",
              params: { name, arguments: { projectId: project.id } },
            },
            token
          );

          const body = yield* decodeJsonResponse(
            response,
            JsonRpcToolCallResponse
          );

          expect(body.result.isError).not.toBe(true);
        }

        const deletion = {
          method: "tools/call" as const,
          params: {
            name: "delete_project",
            arguments: {
              projectId: project.id,
              idempotencyKey: IdempotencyKey.make(generateUuid()),
            },
          },
        };

        for (const response of [
          yield* postMcp(deletion, token),
          yield* postMcp(deletion, token),
        ]) {
          const body = yield* decodeJsonResponse(
            response,
            JsonRpcToolCallResponse
          );

          expect(body.result.isError).not.toBe(true);
          expect(body.result.content[0]?.text).toBe('{"deleted":true}');
        }

        const read = yield* postMcp(
          {
            method: "tools/call",
            params: {
              name: "get_project",
              arguments: { projectId: project.id },
            },
          },
          token
        );

        const missing = yield* decodeJsonResponse(
          read,
          JsonRpcToolCallResponse
        );

        expect(missing.result.isError).toBe(true);
        expect(missing.result.content[0]?.text).toContain("project_not_found");
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("preserves decimal amounts across MCP write codecs", () =>
    Effect.gen(function* () {
      const { workspaceMember, mintAccessToken, postMcp } =
        yield* makeMcpTestHarness();

      const project = yield* dispatchAsWorkspaceMember(workspaceMember)(
        yield* CreateProjectCommand.makeEffect({
          name: ProjectName.make("Budgeted project"),
        }).pipe(Effect.orDie)
      );

      const token = yield* mintAccessToken("openid write");

      const callTool = Effect.fnUntraced(function* (
        name: string,
        args: Extract<
          McpPostRequest,
          { readonly method: "tools/call" }
        >["params"]["arguments"]
      ) {
        const response = yield* postMcp(
          { method: "tools/call", params: { name, arguments: args } },
          token
        );

        const body = yield* decodeJsonResponse(
          response,
          JsonRpcToolCallResponse
        );

        expect(body.result.isError).not.toBe(true);

        return body.result.content[0]?.text ?? "";
      });

      const rateText = yield* callTool("set_hourly_rate", {
        target: HourlyRateTarget.cases.Project.make({ projectId: project.id }),
        amount: "125.25",
      });

      const { hourlyRate } = yield* Schema.decodeEffect(
        Schema.fromJsonString(
          Schema.toCodecJson(Schema.Struct({ hourlyRate: HourlyRate }))
        )
      )(rateText);

      expect(BigDecimal.format(hourlyRate.amount)).toBe("125.25");

      const budgetText = yield* callTool("set_project_budget", {
        projectId: project.id,
        budget: yield* Schema.encodeEffect(Schema.toCodecJson(ProjectBudget))(
          makeProjectBudgetFixture({ amount: "1000.75" })
        ),
      });

      const { projectBudget } = yield* Schema.decodeEffect(
        Schema.fromJsonString(
          Schema.toCodecJson(Schema.Struct({ projectBudget: ProjectBudget }))
        )
      )(budgetText);

      expect(BigDecimal.format(projectBudget.amount)).toBe("1000.75");

      const spendText = yield* callTool("create_spend", {
        target: SpendTarget.cases.Project.make({ projectId: project.id }),
        period: { firstDay: "2026-06-01", lastDay: "2026-06-01" },
        amount: "12.34",
        vendor: "Supplier",
      });

      const spend = yield* Schema.decodeEffect(
        Schema.fromJsonString(Schema.toCodecJson(Spend))
      )(spendText);

      expect(BigDecimal.format(spend.amount)).toBe("12.34");

      const updatedText = yield* callTool("update_spend", {
        spendId: spend.id,
        patch: { amount: "56.78" },
      });

      const updatedSpend = yield* Schema.decodeEffect(
        Schema.fromJsonString(Schema.toCodecJson(Spend))
      )(updatedText);

      expect(BigDecimal.format(updatedSpend.amount)).toBe("56.78");
      expect(updatedSpend.vendor).toBe(spend.vendor);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "hides admin tools from member roles and rejects calls to hidden tools",
    () =>
      Effect.gen(function* () {
        const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
          role: "member",
        });

        const token = yield* mintAccessToken("openid read write");

        const listRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token
        );

        expect(listRes.status).toBe(200);

        const listBody = yield* decodeJsonResponse(
          listRes,
          JsonRpcToolListResponse
        );

        const toolNames = new Set(
          listBody.result.tools.map((tool) => tool.name)
        );

        expect(toolNames.has("list_projects")).toBe(true);
        expect(toolNames.has("create_time_entry")).toBe(true);
        expect(toolNames.has("get_billing")).toBe(false);
        expect(toolNames.has("create_project")).toBe(false);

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
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("maps domain errors to structured McpToolError payloads", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
        role: "member",
      });

      const token = yield* mintAccessToken("openid read");

      const res = yield* postMcp(
        {
          method: "tools/call",
          params: {
            name: "get_project",
            arguments: { projectId: generateUuid() },
          },
        },
        token
      );

      expect(res.status).toBe(200);

      const body = yield* decodeJsonResponse(res, JsonRpcToolCallResponse);
      expect(body.result.isError).toBe(true);

      const error = yield* Schema.decodeEffect(
        Schema.fromJsonString(McpErrorPayload)
      )(body.result.content[0]?.text ?? "");

      expect(error.code).toBe("project_not_found");
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("blocks deactivated members with 403 even with unexpired JWT", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;

      const { workspace, workspaceMember, mintAccessToken, postMcp } =
        yield* makeMcpTestHarness({ role: "member" });

      const token = yield* mintAccessToken("openid read");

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

      const res = yield* postMcp(
        {
          method: "tools/call",
          params: { name: "list_projects", arguments: {} },
        },
        token
      );

      expect(res.status).toBe(403);
      expect(yield* Effect.promise(async () => await res.text())).toBe("");
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns rate_limited tool error when mcpCall rate limit denies",
    () =>
      Effect.gen(function* () {
        const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
          rateLimitResult: Effect.succeed(false),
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

  it.effect("reports tool defects and returns a sanitized error", () =>
    Effect.gen(function* () {
      const defect = new Error("private rate-limit backend credentials");
      const reportedErrors: Array<Error> = [];

      const reporter = ErrorReporter.make(({ error }) => {
        reportedErrors.push(error);
      });

      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness({
        rateLimitResult: Effect.die(defect),
      }).pipe(Effect.provide(ErrorReporter.layer([reporter])));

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
      expect(body.result.content).toStrictEqual([
        {
          type: "text",
          text: "Tool execution failed due to an internal server error.",
        },
      ]);
      expect(reportedErrors.map((error) => error.message)).toStrictEqual([
        defect.message,
      ]);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.live(
    "accepts a fresh DPoP proof and rejects a replayed proof with 401",
    () =>
      Effect.gen(function* () {
        const { baseUrl, mintAccessToken, postMcp } =
          yield* makeMcpTestHarness();

        const dpop = yield* makeDpopClient;
        const token = yield* mintAccessToken("openid read", dpop);

        const proof = yield* dpop.signProof({
          method: "POST",
          url: `${baseUrl}/mcp`,
          accessToken: token,
        });

        const firstRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          undefined,
          proof
        );

        expect(firstRes.status).toBe(200);

        const replayRes = yield* postMcp(
          { method: "tools/list", params: {} },
          token,
          undefined,
          proof
        );

        expect(replayRes.status).toBe(401);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("requires read scope for get_self_workspace_member", () =>
    Effect.gen(function* () {
      const { mintAccessToken, postMcp } = yield* makeMcpTestHarness();
      const openidOnlyToken = yield* mintAccessToken("openid");

      const res = yield* postMcp(
        {
          method: "tools/call",
          params: { name: "get_self_workspace_member", arguments: {} },
        },
        openidOnlyToken
      );

      expect(res.status).toBe(403);
      const wwwAuth = res.headers.get("www-authenticate") ?? "";
      expect(wwwAuth).toContain('error="insufficient_scope"');
      expect(wwwAuth).toContain('scope="read"');
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});
