import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import { HourlyRate, HourlyRateTarget } from "@recount/domain/billing";
import { ProjectBudget } from "@recount/domain/budget";
import { makeProjectBudgetFixture } from "@recount/domain/fixtures/project-budget";
import { Project } from "@recount/domain/project";
import { Spend, SpendTarget } from "@recount/domain/spend";
import { TimeEntry } from "@recount/domain/time-entry";
import { generateUuid, IdempotencyKey, Transaction } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { BigDecimal, Effect, ErrorReporter, Schema } from "effect";
import { McpSchema } from "effect/ai";

import { seedProject } from "../../seed/project.ts";
import { makeMcpTestHarness } from "../harness/mcp.ts";
import { decodeJsonResponse, makeDpopClient } from "../harness/oauth.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const webAppOrigin = "https://app.recount.test";

const McpErrorResult = Schema.Struct({
  isError: Schema.Literal(true),
  content: Schema.Tuple([
    Schema.Struct({
      type: Schema.Literal("text"),
      text: Schema.fromJsonString(
        Schema.Struct({
          code: Schema.String,
          message: Schema.String,
          hint: Schema.optionalKey(Schema.String),
        })
      ),
    }),
  ]),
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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
        expect(authenticated.status).toBe(200);
        expect(authenticated.headers.get("www-authenticate")).toBeNull();

        const body = yield* decodeJsonResponse(
          authenticated,
          McpSchema.JsonRpcResponse.members[1]
        );

        expect(body.error.code).toBe(McpSchema.INVALID_PARAMS_ERROR_CODE);
      }
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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

      const body = yield* decodeJsonResponse(
        response,
        McpSchema.JsonRpcResponse.members[1]
      );

      expect(body.error.code).toBe(McpSchema.INVALID_PARAMS_ERROR_CODE);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("lists annotated tools for admin actors", () =>
    Effect.gen(function* () {
      const harness = yield* makeMcpTestHarness();
      const { tools } = yield* harness.client("openid read");
      const byName = new Map(tools.map((tool) => [tool.name, tool]));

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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("publishes caller inputs without generated or actor fields", () =>
    Effect.gen(function* () {
      const harness = yield* makeMcpTestHarness();
      const { tools } = yield* harness.client("openid read");
      const byName = new Map(tools.map((tool) => [tool.name, tool]));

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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "challenges read-only tokens with 403 insufficient_scope on write calls",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeMcpTestHarness();
        const client = yield* harness.client("openid read");

        const projects = yield* client.callTool(
          "list_projects",
          {},
          Schema.toCodecJson(Schema.Struct({ projects: Schema.Array(Project) }))
        );

        expect(projects.projects).toStrictEqual([]);

        const stepUpRes = yield* harness.postMcp(
          {
            method: "tools/call",
            params: {
              name: "create_time_entry",
              arguments: {
                interval: {
                  start: "2026-06-01T09:00:00.000Z",
                  end: "2026-06-01T10:30:00.000Z",
                },
              },
            },
          },
          client.token
        );

        expect(stepUpRes.status).toBe(403);
        const stepUpHeader = stepUpRes.headers.get("www-authenticate") ?? "";
        expect(stepUpHeader).toContain('error="insufficient_scope"');
        expect(stepUpHeader).toContain('scope="write"');
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "allows write tokens to read and replays idempotent writes without duplicating",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeMcpTestHarness();
        const project = yield* seedProject({ workspace: harness.workspace });
        const client = yield* harness.client("openid write");

        const projects = yield* client.callTool(
          "list_projects",
          {},
          Schema.Struct({ projects: Schema.Array(Project) }).pipe(
            Schema.toCodecJson
          )
        );

        expect(projects.projects).toStrictEqual([project]);

        const idempotencyKey = IdempotencyKey.make(generateUuid());

        const args = {
          projectId: project.id,
          interval: {
            start: "2026-06-01T09:00:00.000Z",
            end: "2026-06-01T10:30:00.000Z",
          },
          notes: "Landing page work",
          idempotencyKey,
        };

        const first = yield* client.callTool(
          "create_time_entry",
          args,
          Schema.toCodecJson(TimeEntry)
        );

        const replay = yield* client.callTool(
          "create_time_entry",
          args,
          Schema.toCodecJson(TimeEntry)
        );

        expect(replay).toStrictEqual(first);

        const listed = yield* client.callTool(
          "list_time_entries",
          args.interval,
          Schema.toCodecJson(
            Schema.Struct({ timeEntries: Schema.Array(TimeEntry) })
          )
        );

        expect(listed.timeEntries).toStrictEqual([first]);
        expect(first.workspaceMemberId).toBe(
          harness.workspaceMember.activeWorkspaceMember.id
        );

        const conflict = yield* client.callToolResult("create_project", {
          name: "Different operation",
          idempotencyKey,
        });

        const error =
          yield* Schema.decodeUnknownEffect(McpErrorResult)(conflict);

        expect(error.content[0].text.code).toBe("idempotency_key_reused");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "updates, unarchives and deletes through the shared Command adapter",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeMcpTestHarness();
        const project = yield* seedProject({ workspace: harness.workspace });
        const client = yield* harness.client("openid write");

        const updated = yield* client.callTool(
          "update_project",
          {
            projectId: project.id,
            patch: { name: "Renamed project" },
          },
          Schema.toCodecJson(Project)
        );

        expect(updated.name).toBe("Renamed project");

        const archived = yield* client.callTool(
          "archive_project",
          { projectId: project.id },
          Schema.toCodecJson(Project)
        );

        expect(archived.archivedAt).not.toBeNull();

        const unarchived = yield* client.callTool(
          "unarchive_project",
          { projectId: project.id },
          Schema.toCodecJson(Project)
        );

        expect(unarchived.archivedAt).toBeNull();

        const deletion = {
          projectId: project.id,
          idempotencyKey: IdempotencyKey.make(generateUuid()),
        };

        for (let attempt = 0; attempt < 2; attempt += 1) {
          expect(
            yield* client.callTool(
              "delete_project",
              deletion,
              Schema.JsonObject
            )
          ).toStrictEqual({ deleted: true });
        }

        const missing = yield* client.callToolResult("get_project", {
          projectId: project.id,
        });

        const error =
          yield* Schema.decodeUnknownEffect(McpErrorResult)(missing);

        expect(error.content[0].text.code).toBe("project_not_found");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("preserves decimal amounts across MCP write codecs", () =>
    Effect.gen(function* () {
      const harness = yield* makeMcpTestHarness();
      const project = yield* seedProject({ workspace: harness.workspace });
      const client = yield* harness.client("openid write");

      const { hourlyRate } = yield* client.callTool(
        "set_hourly_rate",
        {
          hourlyRate: {
            target: HourlyRateTarget.cases.Project.make({
              projectId: project.id,
            }),
            effectiveFrom: null,
            amount: "125.25",
          },
        },
        Schema.toCodecJson(Schema.Struct({ hourlyRate: HourlyRate }))
      );

      expect(
        hourlyRate.amount === null ? null : BigDecimal.format(hourlyRate.amount)
      ).toBe("125.25");

      const { projectBudget } = yield* client.callTool(
        "set_project_budget",
        {
          projectId: project.id,
          budget: yield* Schema.encodeEffect(Schema.toCodecJson(ProjectBudget))(
            makeProjectBudgetFixture({ amount: "1000.75" })
          ),
        },
        Schema.toCodecJson(Schema.Struct({ projectBudget: ProjectBudget }))
      );

      expect(BigDecimal.format(projectBudget.amount)).toBe("1000.75");

      const spend = yield* client.callTool(
        "create_spend",
        {
          target: SpendTarget.cases.Project.make({ projectId: project.id }),
          period: { firstDay: "2026-06-01", lastDay: "2026-06-01" },
          amount: "12.34",
          vendor: "Supplier",
        },
        Schema.toCodecJson(Spend)
      );

      expect(BigDecimal.format(spend.amount)).toBe("12.34");

      const updated = yield* client.callTool(
        "update_spend",
        { spendId: spend.id, patch: { amount: "56.78" } },
        Schema.toCodecJson(Spend)
      );

      expect(BigDecimal.format(updated.amount)).toBe("56.78");
      expect(updated.vendor).toBe(spend.vendor);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "hides admin tools from member roles and rejects calls to hidden tools",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeMcpTestHarness({ role: "member" });
        const { tools, token } = yield* harness.client("openid read write");
        const toolNames = new Set(tools.map((tool) => tool.name));

        expect(toolNames.has("list_projects")).toBe(true);
        expect(toolNames.has("create_time_entry")).toBe(true);
        expect(toolNames.has("get_billing")).toBe(false);
        expect(toolNames.has("create_project")).toBe(false);

        const billingRes = yield* harness.postMcp(
          {
            method: "tools/call",
            params: { name: "get_billing", arguments: {} },
          },
          token
        );

        const body = yield* decodeJsonResponse(
          billingRes,
          McpSchema.JsonRpcResponse.members[1]
        );

        expect(body.error.code).toBe(McpSchema.INVALID_PARAMS_ERROR_CODE);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("maps domain errors to structured McpToolError payloads", () =>
    Effect.gen(function* () {
      const harness = yield* makeMcpTestHarness({ role: "member" });
      const client = yield* harness.client("openid read");

      const result = yield* client.callToolResult("get_project", {
        projectId: generateUuid(),
      });

      const error = yield* Schema.decodeUnknownEffect(McpErrorResult)(result);
      expect(error.content[0].text.code).toBe("project_not_found");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns rate_limited tool error when mcpCall rate limit denies",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeMcpTestHarness({
          rateLimitResult: Effect.succeed(false),
        });

        const client = yield* harness.client("openid read");
        const result = yield* client.callToolResult("list_projects", {});
        const error = yield* Schema.decodeUnknownEffect(McpErrorResult)(result);
        expect(error.content[0].text.code).toBe("rate_limited");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("reports tool defects and returns a sanitized error", () =>
    Effect.gen(function* () {
      const defect = new Error("private rate-limit backend credentials");
      const reportedErrors: Array<Error> = [];

      const reporter = ErrorReporter.make(({ error }) => {
        reportedErrors.push(error);
      });

      const harness = yield* makeMcpTestHarness({
        rateLimitResult: Effect.die(defect),
      }).pipe(Effect.provide(ErrorReporter.layer([reporter])));

      const client = yield* harness.client("openid read");
      const result = yield* client.callToolResult("list_projects", {});
      expect(result.isError).toBe(true);
      expect(result.content).toStrictEqual([
        {
          type: "text",
          text: "Tool execution failed due to an internal server error.",
        },
      ]);
      expect(reportedErrors.map((error) => error.message)).toStrictEqual([
        defect.message,
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
