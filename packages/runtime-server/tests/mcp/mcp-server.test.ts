import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  actorHasPermission,
  generateUuid,
  Transaction,
  WorkspaceActor,
  WorkspaceActorAuthorization,
  WorkspacePermission,
} from "@recount/kernel";
import { mcpResources, oauthWorkspaceIdClaim } from "@recount/protocol/oauth";
import type { McpResource } from "@recount/protocol/oauth";
import { eq } from "drizzle-orm";
import {
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Logger,
  Ref,
  References,
  Schema,
} from "effect";
import { McpProtocol, McpServer, McpTest } from "effect/ai";
import { TestClock } from "effect/testing";

import { WorkspaceMemberResolver } from "#auth";
import { CodeExecutor } from "#code-executor";
import { statelessCapabilitiesLayer } from "#execution";
import { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import { seedProject } from "../../seed/project.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { resolveAuthenticatedMcpActor } from "../../src/mcp/mcp-auth.ts";
import { mcpOperations } from "../../src/mcp/mcp-operations.ts";
import { mcpToolsRegistrationsLayer } from "../../src/mcp/mcp-tools.ts";
import { RequestedMcpResource } from "../../src/mcp/requested-mcp-resource.ts";
import { makeHttpMcpServer } from "../harness/http-mcp-server.ts";
import { codeExecutorLocalLayer } from "../harness/local-code-executor.ts";
import { mcpClientId, readJson } from "../harness/oauth.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const mcpCapabilitiesLayer = statelessCapabilitiesLayer.pipe(
  Layer.provide(pgliteRuntimeTestLayer)
);

const allowingMcpCallRateLimit = McpCallRateLimit.of({
  allows: () => Effect.succeed(true),
});

/** The host ports of an MCP request: a local executor and an MCP call rate limit that allows every call. */
const provideMcpTestLayers = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.provide([
      codeExecutorLocalLayer,
      Layer.succeed(McpCallRateLimit, allowingMcpCallRateLimit),
    ]),
    Effect.provide(Layer.merge(mcpCapabilitiesLayer, pgliteRuntimeTestLayer))
  );

const decodeJwtPayload = (jwt: string) =>
  Schema.decodeSync(
    Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
  )(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString("utf-8"));

const workspaceMemberClaims = (
  workspaceMember: SeededWorkspaceMember,
  scope: string
) => ({
  sub: workspaceMember.user.id,
  [oauthWorkspaceIdClaim]: workspaceMember.actor.workspaceId,
  client_id: mcpClientId,
  scope,
});

const makeTestClient = Effect.fnUntraced(function* (
  workspaceMember: SeededWorkspaceMember,
  scope: string,
  mcpResource: McpResource
) {
  const actor = yield* resolveAuthenticatedMcpActor(
    workspaceMemberClaims(workspaceMember, scope),
    mcpResource
  ).pipe(Effect.provide(WorkspaceMemberResolver.layer));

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
    { protocols: [McpProtocol.v2026_07_28] }
  );
});

type TestClient = Effect.Success<ReturnType<typeof makeTestClient>>;

const declaredMcpOperations = (declarations: string) =>
  [...declarations.matchAll(/^function (?<name>\w+)\(/gmu)].map(
    (match) => match.groups?.name
  );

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

const SearchOutput = Schema.Struct({
  declarationsVersion: Schema.String,
  declarations: Schema.String,
});

const ExecuteOutput = Schema.Struct({
  result: Schema.optionalKey(Schema.Json),
  error: Schema.optionalKey(McpToolErrorContent),
  operations: Schema.Array(
    Schema.Struct({
      operation: Schema.String,
      status: Schema.String,
      code: Schema.optionalKey(Schema.String),
    })
  ),
});

const execute = (client: TestClient, code: string) =>
  client
    .callTool({ name: "execute", arguments: { code } })
    .pipe(
      Effect.flatMap(({ structuredContent }) =>
        Schema.decodeUnknownEffect(ExecuteOutput)(structuredContent)
      )
    );

const listTimeEntryNotes = (client: TestClient) =>
  execute(
    client,
    `async () => (await recount.listTimeEntries({ start: "2026-10-01T00:00:00.000Z", end: "2026-11-01T00:00:00.000Z" })).map((entry) => entry.notes)`
  ).pipe(Effect.map(({ result }) => result));

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

const responseText = (response: globalThis.Response) =>
  Effect.promise(async () => await response.text());

describe("Recount MCP server", () => {
  it("derives the smallest OAuth scope for each MCP Operation", () => {
    expect(mcpOperations.listProjectBurns.oauthScope).toBe("read");
    expect(mcpOperations.createTimeEntry.oauthScope).toBe("write");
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
          client_id: mcpClientId,
        },
        mcpResources.mcp
      ).pipe(Effect.provide(WorkspaceMemberResolver.layer));

      expect(
        WorkspacePermission.literals.filter((permission) =>
          actorHasPermission(actor, permission)
        )
      ).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a token without a client_id claim", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const error = yield* resolveAuthenticatedMcpActor(
        {
          sub: workspaceMember.user.id,
          [oauthWorkspaceIdClaim]: workspace.id,
          scope: "read",
        },
        mcpResources.mcp
      ).pipe(Effect.provide(WorkspaceMemberResolver.layer), Effect.flip);

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("caps a write grant to read at /mcp/readonly", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const actor = yield* resolveAuthenticatedMcpActor(
        workspaceMemberClaims(workspaceMember, "openid read write"),
        mcpResources.readonlyMcp
      ).pipe(Effect.provide(WorkspaceMemberResolver.layer));

      expect(actor.authorization).toStrictEqual(
        WorkspaceActorAuthorization.cases.OauthGrant.make({
          scopes: ["read"],
          clientId: mcpClientId,
        })
      );
      expect(actor.surface).toBe("mcp");
      expect(actorHasPermission(actor, "time-entry:read-own")).toBe(true);
      expect(actorHasPermission(actor, "time-entry:write-own")).toBe(false);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("lists only search and execute at both resources", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      for (const mcpResource of [mcpResources.mcp, mcpResources.readonlyMcp]) {
        const client = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResource
        );

        const { tools } = yield* client.listTools();

        expect(tools.map((tool) => tool.name)).toStrictEqual([
          "search",
          "execute",
        ]);
      }
    }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "searches only the MCP Operations that the live Workspace Role and the resource allow, whatever the grant",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const regularWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const searchDeclarations = Effect.fnUntraced(function* (
          workspaceMember: SeededWorkspaceMember,
          mcpResource: McpResource,
          query: string
        ) {
          const client = yield* makeTestClient(
            workspaceMember,
            "read",
            mcpResource
          );

          const searched = yield* client.callTool({
            name: "search",
            arguments: { query },
          });

          return yield* Schema.decodeUnknownEffect(SearchOutput)(
            searched.structuredContent
          );
        });

        const adminSearch = yield* searchDeclarations(
          adminWorkspaceMember,
          mcpResources.mcp,
          ""
        );

        expect(declaredMcpOperations(adminSearch.declarations)).toStrictEqual([
          "listProjects",
          "listClients",
          "listActivities",
          "listWorkspaceMembers",
          "listTimeEntries",
          "createTimeEntry",
          "updateTimeEntry",
          "listSpends",
          "listProjectBurns",
        ]);
        expect(adminSearch.declarations).toContain(
          "listTimeEntries(input: ListTimeEntriesInput): Promise<ListTimeEntriesOutput>"
        );
        expect(adminSearch.declarations).toContain(
          "Needs the write OAuth scope."
        );

        const regularSearch = yield* searchDeclarations(
          regularWorkspaceMember,
          mcpResources.mcp,
          ""
        );

        expect(declaredMcpOperations(regularSearch.declarations)).toStrictEqual(
          [
            "listProjects",
            "listClients",
            "listActivities",
            "listWorkspaceMembers",
            "listTimeEntries",
            "createTimeEntry",
            "updateTimeEntry",
          ]
        );
        expect(regularSearch.declarationsVersion).toBe(
          adminSearch.declarationsVersion
        );

        const readonlySearch = yield* searchDeclarations(
          adminWorkspaceMember,
          mcpResources.readonlyMcp,
          "time entries"
        );

        expect(
          declaredMcpOperations(readonlySearch.declarations)
        ).toStrictEqual(["listTimeEntries"]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "composes MCP Operations in one run and returns domain failures with their code and hint",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const project = yield* seedProject({ workspace });

        const client = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        );

        const composed = yield* execute(
          client,
          `async () => {
            const [project] = await recount.listProjects();
            const created = await recount.createTimeEntry({
              interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
              projectId: project.id,
              notes: "MCP integration test",
            });
            const listed = await recount.listTimeEntries({
              start: "2026-10-09T00:00:00.000Z",
              end: "2026-10-10T00:00:00.000Z",
            });
            return { createdProjectId: created.projectId, listedNotes: listed.map((entry) => entry.notes) };
          }`
        );

        expect(composed).toStrictEqual({
          result: {
            createdProjectId: project.id,
            listedNotes: ["MCP integration test"],
          },
          operations: [
            { operation: "listProjects", status: "ok" },
            { operation: "createTimeEntry", status: "ok" },
            { operation: "listTimeEntries", status: "ok" },
          ],
        });

        const failures = yield* execute(
          client,
          `async () => {
            const codes = [];
            for (const call of [
              () => recount.createTimeEntry({
                interval: { start: "2026-10-09T11:00:00.000Z", end: "2026-10-09T12:00:00.000Z" },
                projectId: "${generateUuid()}",
              }),
              () => recount.updateTimeEntry({ timeEntryId: "${generateUuid()}", patch: {} }),
            ]) {
              await call().catch((error) => codes.push({ code: error.code, hint: error.hint }));
            }
            return codes;
          }`
        );

        expect(failures).toStrictEqual({
          result: [
            {
              code: "project_not_found",
              hint: "Use listProjects to find the projectId.",
            },
            {
              code: "time_entry_not_found",
              hint: "Use listTimeEntries with a range that contains the Time Entry to find its timeEntryId.",
            },
          ],
          operations: [
            {
              operation: "createTimeEntry",
              status: "failed",
              code: "project_not_found",
            },
            {
              operation: "updateTimeEntry",
              status: "failed",
              code: "time_entry_not_found",
            },
          ],
        });
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "answers an MCP Operation that the role allows and the grant refuses with insufficient_scope",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        );

        const refused = yield* execute(
          client,
          `async () => {
            await recount.listProjects();
            return await recount.createTimeEntry({
              interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
            }).catch((error) => ({ code: error.code, hint: error.hint }));
          }`
        );

        expect(refused).toStrictEqual({
          result: {
            code: "insufficient_scope",
            hint: "Ask the user to connect again and grant the write scope. Do not retry before that.",
          },
          operations: [
            { operation: "listProjects", status: "ok" },
            {
              operation: "createTimeEntry",
              status: "failed",
              code: "insufficient_scope",
            },
          ],
        });
        expect(
          yield* listTimeEntryNotes(
            yield* makeTestClient(workspaceMember, "read", mcpResources.mcp)
          )
        ).toStrictEqual([]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "ends a run at the first call past the operation limit, also when the code catches the refusal, and stops a hanging run",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        );

        const operationLimitEntry = {
          operation: "listClients",
          status: "failed",
          code: "operation_limit_reached",
        };

        const runaway = yield* execute(
          client,
          `async () => { while (true) await recount.listClients(); }`
        );

        expect(runaway.error?.code).toBe("code_failed");
        expect(runaway.operations).toHaveLength(51);
        expect(runaway.operations.at(-1)).toStrictEqual(operationLimitEntry);

        const catching = yield* execute(
          client,
          `async () => {
            for (let turn = 0; turn < 200; turn++) {
              try {
                await recount.listClients();
              } catch (error) {
                if (error.code === "run_ended") return "ended";
              }
            }
            return "not ended";
          }`
        );

        expect(catching.result).toBe("ended");
        expect(catching.operations).toHaveLength(51);
        expect(catching.operations.at(-1)).toStrictEqual(operationLimitEntry);

        const hanging = yield* execute(
          client,
          `async () => { await new Promise(() => {}); }`
        ).pipe(Effect.forkChild);

        yield* TestClock.adjust("30 seconds");

        expect(yield* Fiber.join(hanging)).toStrictEqual({
          error: {
            code: "run_timed_out",
            message: "The run stopped after 30 seconds.",
            hint: "Check the operations of the run. Send a write again only with its same idempotencyKey.",
          },
          operations: [],
        });
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "waits for an MCP Operation that the code did not await, logs it, and applies none after the run ends",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        );

        const unawaited = yield* execute(
          client,
          `async () => {
            recount
              .createTimeEntry({
                interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
                notes: "Not awaited",
              })
              .then(() =>
                recount.createTimeEntry({
                  interval: { start: "2026-10-09T11:00:00.000Z", end: "2026-10-09T12:00:00.000Z" },
                  notes: "After the end",
                })
              )
              .catch(() => {});
            return "returned";
          }`
        );

        expect(unawaited).toStrictEqual({
          result: "returned",
          operations: [{ operation: "createTimeEntry", status: "ok" }],
        });
        expect(yield* listTimeEntryNotes(client)).toStrictEqual([
          "Not awaited",
        ]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "logs an MCP Operation that is still running after the wait as pending, then interrupts it",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const interrupted = yield* Deferred.make<boolean>();
        const rateLimitCallCount = yield* Ref.make(0);

        const client = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        ).pipe(
          Effect.provideService(
            McpCallRateLimit,
            McpCallRateLimit.of({
              allows: () =>
                Ref.getAndUpdate(rateLimitCallCount, (count) => count + 1).pipe(
                  Effect.flatMap((count) =>
                    count === 0
                      ? Effect.succeed(true)
                      : Effect.never.pipe(
                          Effect.onInterrupt(() =>
                            Deferred.succeed(interrupted, true)
                          )
                        )
                  )
                ),
            })
          )
        );

        const run = yield* execute(
          client,
          `async () => { recount.listClients(); return "returned"; }`
        ).pipe(Effect.forkChild);

        yield* TestClock.adjust("10 seconds");

        expect(yield* Fiber.join(run)).toStrictEqual({
          result: "returned",
          operations: [{ operation: "listClients", status: "pending" }],
        });
        expect(yield* Deferred.isDone(interrupted)).toBe(true);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "refuses a run or an MCP Operation that the rate limit refuses, before it starts",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const refusedRunClient = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        ).pipe(
          Effect.provideService(
            McpCallRateLimit,
            McpCallRateLimit.of({ allows: () => Effect.succeed(false) })
          ),
          Effect.provideService(
            CodeExecutor,
            CodeExecutor.of({
              run: () => Effect.die(new Error("Unexpected code run")),
            })
          )
        );

        const refusedRun = yield* refusedRunClient.callTool({
          name: "execute",
          arguments: { code: "async () => 1" },
        });

        expect(refusedRun.isError).toBe(true);
        expect(yield* decodeToolErrorContent(refusedRun.content)).toMatchObject(
          { code: "rate_limited" }
        );

        const allowances = [true, false];

        const refusedOperationClient = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        ).pipe(
          Effect.provideService(
            McpCallRateLimit,
            McpCallRateLimit.of({
              allows: () => Effect.succeed(allowances.shift() ?? false),
            })
          )
        );

        const refusedOperation = yield* execute(
          refusedOperationClient,
          `async () => recount.createTimeEntry({
            interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
          }).catch((error) => error.code)`
        );

        expect(refusedOperation).toStrictEqual({
          result: "rate_limited",
          operations: [
            {
              operation: "createTimeEntry",
              status: "failed",
              code: "rate_limited",
            },
          ],
        });
        expect(
          yield* listTimeEntryNotes(
            yield* makeTestClient(workspaceMember, "read", mcpResources.mcp)
          )
        ).toStrictEqual([]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "returns defects sanitized and a result that JSON cannot hold as an error",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const allowances = [true];

        const operationDefectClient = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        ).pipe(
          Effect.provideService(
            McpCallRateLimit,
            McpCallRateLimit.of({
              allows: () =>
                allowances.shift() === true
                  ? Effect.succeed(true)
                  : Effect.die(new Error("Rate limit store is down")),
            })
          )
        );

        expect(
          yield* execute(
            operationDefectClient,
            `async () => recount.listClients().catch((error) => ({ code: error.code, message: error.message }))`
          )
        ).toStrictEqual({
          result: {
            code: "internal_error",
            message: "The operation failed on the server.",
          },
          operations: [
            {
              operation: "listClients",
              status: "failed",
              code: "internal_error",
            },
          ],
        });

        const executorDefectClient = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        ).pipe(
          Effect.provideService(
            CodeExecutor,
            CodeExecutor.of({
              run: () => Effect.die(new Error("Worker Loader is down")),
            })
          )
        );

        const executorDefect = yield* executorDefectClient.callTool({
          name: "execute",
          arguments: { code: "async () => 1" },
        });

        expect(executorDefect.isError).toBe(true);
        expect(JSON.stringify(executorDefect.content)).not.toContain(
          "Worker Loader is down"
        );

        const client = yield* makeTestClient(
          workspaceMember,
          "read",
          mcpResources.mcp
        );

        expect(
          yield* execute(client, `async () => ({ total: 10n })`)
        ).toStrictEqual({
          error: {
            code: "result_not_json",
            message:
              "The code returned a value that JSON cannot hold, such as a BigInt or a cycle.",
            hint: "Return plain objects, arrays, strings, numbers, booleans or null.",
          },
          operations: [],
        });
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "offers no delete in execute and applies a write once when one run reuses its idempotencyKey",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const timeEntry = yield* seedTimeEntry({
          member: workspaceMember,
          interval: {
            start: DateTime.makeUnsafe("2026-10-08T09:00:00Z"),
            end: DateTime.makeUnsafe("2026-10-08T10:00:00Z"),
          },
          notes: "Seeded",
        });

        const client = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        );

        const deleteAttempt = yield* execute(
          client,
          `async () => recount.deleteTimeEntry({ timeEntryId: "${timeEntry.id}" })`
        );

        expect(deleteAttempt.error?.message).toContain("deleteTimeEntry");
        expect(deleteAttempt.operations).toStrictEqual([]);

        const reused = yield* execute(
          client,
          `async () => {
            const input = {
              interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
              notes: "Created once",
              idempotencyKey: "${generateUuid()}",
            };
            const first = await recount.createTimeEntry(input);
            const second = await recount.createTimeEntry(input);
            return first.id === second.id;
          }`
        );

        expect(reused.result).toBe(true);
        expect(yield* listTimeEntryNotes(client)).toStrictEqual([
          "Seeded",
          "Created once",
        ]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "applies a write once per Workspace Member and idempotencyKey, refuses other key formats, and logs conflicts with the OAuth client",
    () => {
      const warningAnnotations: Array<
        (typeof References.CurrentLogAnnotations)["Service"]
      > = [];

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* makeTestClient(
          workspaceMember,
          "write",
          mcpResources.mcp
        );

        const idempotencyKey = generateUuid();

        const createTimeEntry = (
          executingClient: TestClient,
          notes: string,
          key: string
        ) =>
          execute(
            executingClient,
            `async () => recount.createTimeEntry({
              interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" },
              notes: "${notes}",
              idempotencyKey: "${key}",
            }).catch((error) => error.code + ": " + error.message)`
          ).pipe(Effect.map(({ result }) => result));

        const created = yield* createTimeEntry(
          client,
          "First delivery",
          idempotencyKey
        );

        expect(created).toMatchObject({ notes: "First delivery" });
        expect(
          yield* createTimeEntry(client, "First delivery", idempotencyKey)
        ).toStrictEqual(created);
        expect(
          yield* createTimeEntry(client, "Changed arguments", idempotencyKey)
        ).toStrictEqual(created);
        expect(yield* listTimeEntryNotes(client)).toStrictEqual([
          "First delivery",
        ]);

        const conflicting = yield* execute(
          client,
          `async () => recount.updateTimeEntry({
            timeEntryId: "${generateUuid()}",
            patch: {},
            idempotencyKey: "${idempotencyKey}",
          }).catch((error) => error.code)`
        );

        expect(conflicting.result).toBe("idempotency_key_reused");

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        expect(
          yield* createTimeEntry(
            yield* makeTestClient(
              otherWorkspaceMember,
              "write",
              mcpResources.mcp
            ),
            "First delivery",
            idempotencyKey
          )
        ).toMatch(/^idempotency_key_reused/u);

        const uuidV4Key = yield* createTimeEntry(
          client,
          "Version 4 key",
          "0b7e2f0e-4c1a-4f2b-9d3e-8a6b5c4d3e2f"
        );

        expect(uuidV4Key).toMatch(/^invalid_input: .*Expected a UUID v7/su);
        expect(warningAnnotations).toContainEqual(
          expect.objectContaining({
            idempotencyKey,
            surface: "mcp",
            oauthClientId: mcpClientId,
          })
        );
      }).pipe(
        Effect.scoped,
        provideMcpTestLayers,
        Effect.provide(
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
          )
        )
      );
    }
  );

  it.effect(
    "prevents an Admin with the write OAuth scope from editing another Workspace Member's Time Entry",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherTimeEntry = yield* seedTimeEntry({
          member: otherWorkspaceMember,
          interval: {
            start: DateTime.makeUnsafe("2026-10-09T09:00:00Z"),
            end: DateTime.makeUnsafe("2026-10-09T10:00:00Z"),
          },
        });

        const client = yield* makeTestClient(
          adminWorkspaceMember,
          "read write",
          mcpResources.mcp
        );

        const updated = yield* execute(
          client,
          `async () => recount.updateTimeEntry({ timeEntryId: "${otherTimeEntry.id}", patch: { notes: "Should be refused" } })`
        );

        expect(updated.operations).toStrictEqual([
          {
            operation: "updateTimeEntry",
            status: "failed",
            code: "time_entry_not_found",
          },
        ]);
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "answers /mcp with RFC 9728 challenges, a read step-up for a grant without a Recount scope, and live deactivation checks",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const adminWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const regularWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const server = yield* makeHttpMcpServer();
        const adminSession = yield* server.signIn(adminWorkspaceMember);

        const readToken = yield* server.mintAccessToken({
          cookie: adminSession.cookie,
          scope: "openid read",
          resource: `${server.mcpOrigin}/mcp`,
        });

        const unauthenticated = yield* server.postMcp(
          mcpResources.mcp,
          { id: 1, method: "tools/list" },
          {}
        );

        expect(unauthenticated.status).toBe(401);
        expect(unauthenticated.headers.get("www-authenticate")).toContain(
          `resource_metadata="${server.mcpOrigin}/.well-known/oauth-protected-resource/mcp"`
        );

        const metadata = yield* server.getDiscovery(
          "/.well-known/oauth-protected-resource/mcp"
        );

        expect(
          yield* readJson(
            metadata,
            Schema.Struct({
              resource: Schema.String,
              authorization_servers: Schema.Array(Schema.String),
            })
          )
        ).toStrictEqual({
          resource: `${server.mcpOrigin}/mcp`,
          authorization_servers: [`${server.apiOrigin}/api/auth`],
        });

        const listed = yield* server.postMcp(
          mcpResources.mcp,
          { id: 2, method: "tools/list" },
          bearer(readToken)
        );

        expect(listed.status).toBe(200);
        expect(yield* responseText(listed)).toContain('"name":"execute"');

        const regularSession = yield* server.signIn(regularWorkspaceMember);

        const openidToken = yield* server.mintAccessToken({
          cookie: regularSession.cookie,
          scope: "openid",
          resource: `${server.mcpOrigin}/mcp`,
        });

        const stepUp = yield* server.postMcp(
          mcpResources.mcp,
          {
            id: 3,
            method: "tools/call",
            params: { name: "search", arguments: { query: "" } },
          },
          bearer(openidToken)
        );

        expect(stepUp.status).toBe(403);
        const stepUpHeader = stepUp.headers.get("www-authenticate") ?? "";
        expect(stepUpHeader).toContain('error="insufficient_scope"');
        expect(stepUpHeader).toContain('scope="read"');
        expect(stepUpHeader).toContain(
          `resource_metadata="${server.mcpOrigin}/.well-known/oauth-protected-resource/mcp"`
        );

        const writeToken = yield* server.mintAccessToken({
          cookie: regularSession.cookie,
          scope: "openid write",
          resource: `${server.mcpOrigin}/mcp`,
        });

        const writeCoversRead = yield* server.postMcp(
          mcpResources.mcp,
          {
            id: 4,
            method: "tools/call",
            params: { name: "search", arguments: { query: "" } },
          },
          bearer(writeToken)
        );

        expect(writeCoversRead.status).toBe(200);
        expect(yield* responseText(writeCoversRead)).toContain(
          '"isError":false'
        );

        yield* transaction.withTransaction(workspace.id)(
          database.drizzle
            .update(workspaceMembersTable)
            .set({ status: "inactive", role: null })
            .where(
              eq(
                workspaceMembersTable.id,
                adminWorkspaceMember.activeWorkspaceMember.id
              )
            )
            .execute()
        );

        const deactivated = yield* server.postMcp(
          mcpResources.mcp,
          { id: 5, method: "tools/list" },
          bearer(readToken)
        );

        expect(deactivated.status).toBe(403);
        expect(yield* responseText(deactivated)).toContain("-32001");
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "accepts only OAuth access tokens issued for the requested resource",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const server = yield* makeHttpMcpServer();
        const session = yield* server.signIn(adminWorkspaceMember);

        const readonlyToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read",
          resource: `${server.mcpOrigin}/mcp/readonly`,
        });

        const mcpToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read",
          resource: `${server.mcpOrigin}/mcp`,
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

        const otherStageAudience = yield* server.postMcpToResourceServer(
          {
            mcpOrigin: "https://other-stage-mcp.recount.test",
            apiOrigin: server.apiOrigin,
          },
          mcpResources.mcp,
          toolsList,
          bearer(mcpToken)
        );

        // The same authorization server under another origin, so the keys match and only the issuer differs.
        const otherIssuer = yield* server.postMcpToResourceServer(
          {
            mcpOrigin: server.mcpOrigin,
            apiOrigin: server.apiOrigin.replace("127.0.0.1", "localhost"),
          },
          mcpResources.mcp,
          toolsList,
          bearer(mcpToken)
        );

        const claims = decodeJwtPayload(mcpToken);
        const { client_id: _clientId, ...claimsWithoutClientId } = claims;

        const withAllClaims = yield* server.postMcp(
          mcpResources.mcp,
          toolsList,
          bearer(yield* server.signJwt(claims))
        );

        const withoutClientId = yield* server.postMcp(
          mcpResources.mcp,
          toolsList,
          bearer(yield* server.signJwt(claimsWithoutClientId))
        );

        expect(session.sessionToken).not.toBe("");
        expect(withAllClaims.status).toBe(200);
        expect(withAllClaims.headers.get("www-authenticate")).toBeNull();
        expect(
          [...refused, otherStageAudience, otherIssuer, withoutClientId].map(
            (response) => response.status
          )
        ).toStrictEqual([401, 401, 401, 401, 401, 401, 401]);
        expect(withoutClientId.headers.get("www-authenticate")).toContain(
          'error="invalid_token"'
        );
        expect(withoutClientId.headers.get("www-authenticate")).toContain(
          `resource_metadata="${server.mcpOrigin}/.well-known/oauth-protected-resource/mcp"`
        );
        expect(otherIssuer.headers.get("www-authenticate")).toContain(
          'error="invalid_token"'
        );
        expect(refused[1]?.headers.get("www-authenticate")).toContain(
          `resource_metadata="${server.mcpOrigin}/.well-known/oauth-protected-resource/mcp/readonly"`
        );
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );

  it.effect(
    "caps every grant at /mcp/readonly to read and advertises only read",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const adminWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const server = yield* makeHttpMcpServer();
        const session = yield* server.signIn(adminWorkspaceMember);

        const metadata = yield* server.getDiscovery(
          "/.well-known/oauth-protected-resource/mcp/readonly"
        );

        expect(metadata.status).toBe(200);
        expect(
          yield* readJson(
            metadata,
            Schema.Struct({
              resource: Schema.String,
              authorization_servers: Schema.Array(Schema.String),
              scopes_supported: Schema.Array(Schema.String),
            })
          )
        ).toStrictEqual({
          resource: `${server.mcpOrigin}/mcp/readonly`,
          authorization_servers: [`${server.apiOrigin}/api/auth`],
          scopes_supported: ["read"],
        });

        const writeToken = yield* server.mintAccessToken({
          cookie: session.cookie,
          scope: "openid read write",
          resource: `${server.mcpOrigin}/mcp/readonly`,
        });

        const writeCall = yield* server.postMcp(
          mcpResources.readonlyMcp,
          {
            id: 1,
            method: "tools/call",
            params: {
              name: "execute",
              arguments: {
                code: `async () => recount.createTimeEntry({ interval: { start: "2026-10-09T09:00:00.000Z", end: "2026-10-09T10:00:00.000Z" } })`,
              },
            },
          },
          bearer(writeToken)
        );

        const writeCallText = yield* responseText(writeCall);

        expect(writeCall.status).toBe(200);
        expect(writeCallText).toContain("createTimeEntry");
        expect(writeCallText).toContain('"operations":[]');
      }).pipe(Effect.scoped, provideMcpTestLayers)
  );
});
