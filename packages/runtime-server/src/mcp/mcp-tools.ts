import {
  hasRoleAtLeast,
  requirePermission,
  TooManyRequestsError,
  WorkspaceActor,
} from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import type { Context } from "effect";
import { Effect, Layer } from "effect";
import { McpServer, Toolkit } from "effect/ai";

import { withWorkspaceExecution } from "#execution";
import type { WorkspaceExecutionDependencies } from "#execution";
import { RateLimits } from "#rate-limits";

import { mcpOperations } from "./mcp-operations.ts";
import { internalToolError, toMcpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";

type McpToolServerServices = RateLimits | WorkspaceExecutionDependencies;

const MemberMcpToolkit = Toolkit.make(
  mcpOperations.list_time_entries.tool,
  mcpOperations.create_time_entry.tool,
  mcpOperations.update_time_entry.tool,
  mcpOperations.delete_time_entry.tool,
  mcpOperations.list_projects.tool,
  mcpOperations.get_project.tool,
  mcpOperations.list_clients.tool,
  mcpOperations.get_client.tool,
  mcpOperations.list_activities.tool,
  mcpOperations.get_activity.tool,
  mcpOperations.get_self_workspace_member.tool,
  mcpOperations.list_workspace_members.tool
);

const AdminMcpToolkit = Toolkit.make(
  mcpOperations.create_project.tool,
  mcpOperations.update_project.tool,
  mcpOperations.archive_project.tool,
  mcpOperations.unarchive_project.tool,
  mcpOperations.delete_project.tool,
  mcpOperations.create_client.tool,
  mcpOperations.update_client.tool,
  mcpOperations.archive_client.tool,
  mcpOperations.unarchive_client.tool,
  mcpOperations.delete_client.tool,
  mcpOperations.create_activity.tool,
  mcpOperations.update_activity.tool,
  mcpOperations.archive_activity.tool,
  mcpOperations.unarchive_activity.tool,
  mcpOperations.delete_activity.tool,
  mcpOperations.get_billing.tool,
  mcpOperations.set_hourly_rate.tool,
  mcpOperations.list_project_burns.tool,
  mcpOperations.set_project_budget.tool,
  mcpOperations.list_spends.tool,
  mcpOperations.create_spend.tool,
  mcpOperations.update_spend.tool,
  mcpOperations.delete_spend.tool
);

const adminOnlyVisibility = McpServer.visibility(
  Effect.fnUntraced(function* () {
    const workspaceActor = yield* WorkspaceActor;

    return hasRoleAtLeast(workspaceActor.role, "admin");
  })
);

const runOperationWithGuards = Effect.fnUntraced(function* <A, R>(
  operation: {
    readonly name: string;
    readonly permissions: ReadonlyArray<WorkspacePermission>;
  },
  serverContext: Context.Context<McpToolServerServices>,
  execute: Effect.Effect<A, McpToolDomainError, R>
) {
  return yield* Effect.gen(function* () {
    const workspaceActor = yield* WorkspaceActor;
    const rateLimits = yield* RateLimits;

    yield* Effect.forEach(
      operation.permissions,
      (permission) => requirePermission(workspaceActor, permission),
      { concurrency: 1, discard: true }
    );

    const isAllowed = yield* rateLimits.allows(
      "mcpCall",
      workspaceActor.workspaceMemberId
    );

    if (!isAllowed) {
      return yield* new TooManyRequestsError();
    }

    return yield* withWorkspaceExecution(execute);
  }).pipe(
    Effect.provide(serverContext),
    Effect.withSpan(`Mcp.Tool.${operation.name}`),
    Effect.mapError(toMcpToolError),
    Effect.catchDefect((defect) =>
      Effect.logError("MCP tool defect", {
        tool: operation.name,
        defect,
      }).pipe(Effect.andThen(Effect.fail(internalToolError)))
    )
  );
});

const memberToolkitHandlersLayer = MemberMcpToolkit.toLayer(
  Effect.gen(function* () {
    const serverContext = yield* Effect.context<McpToolServerServices>();

    const makeHandler =
      <Params, A, R>(operation: {
        readonly name: string;
        readonly permissions: ReadonlyArray<WorkspacePermission>;
        readonly run: (
          params: Params
        ) => Effect.Effect<A, McpToolDomainError, R>;
      }) =>
      (params: Params) =>
        runOperationWithGuards(operation, serverContext, operation.run(params));

    return {
      list_time_entries: makeHandler(mcpOperations.list_time_entries),
      create_time_entry: makeHandler(mcpOperations.create_time_entry),
      update_time_entry: makeHandler(mcpOperations.update_time_entry),
      delete_time_entry: makeHandler(mcpOperations.delete_time_entry),
      list_projects: makeHandler(mcpOperations.list_projects),
      get_project: makeHandler(mcpOperations.get_project),
      list_clients: makeHandler(mcpOperations.list_clients),
      get_client: makeHandler(mcpOperations.get_client),
      list_activities: makeHandler(mcpOperations.list_activities),
      get_activity: makeHandler(mcpOperations.get_activity),
      get_self_workspace_member: makeHandler(
        mcpOperations.get_self_workspace_member
      ),
      list_workspace_members: makeHandler(mcpOperations.list_workspace_members),
    };
  })
);

const adminToolkitHandlersLayer = AdminMcpToolkit.toLayer(
  Effect.gen(function* () {
    const serverContext = yield* Effect.context<McpToolServerServices>();

    const makeHandler =
      <Params, A, R>(operation: {
        readonly name: string;
        readonly permissions: ReadonlyArray<WorkspacePermission>;
        readonly run: (
          params: Params
        ) => Effect.Effect<A, McpToolDomainError, R>;
      }) =>
      (params: Params) =>
        runOperationWithGuards(operation, serverContext, operation.run(params));

    return {
      create_project: makeHandler(mcpOperations.create_project),
      update_project: makeHandler(mcpOperations.update_project),
      archive_project: makeHandler(mcpOperations.archive_project),
      unarchive_project: makeHandler(mcpOperations.unarchive_project),
      delete_project: makeHandler(mcpOperations.delete_project),
      create_client: makeHandler(mcpOperations.create_client),
      update_client: makeHandler(mcpOperations.update_client),
      archive_client: makeHandler(mcpOperations.archive_client),
      unarchive_client: makeHandler(mcpOperations.unarchive_client),
      delete_client: makeHandler(mcpOperations.delete_client),
      create_activity: makeHandler(mcpOperations.create_activity),
      update_activity: makeHandler(mcpOperations.update_activity),
      archive_activity: makeHandler(mcpOperations.archive_activity),
      unarchive_activity: makeHandler(mcpOperations.unarchive_activity),
      delete_activity: makeHandler(mcpOperations.delete_activity),
      get_billing: makeHandler(mcpOperations.get_billing),
      set_hourly_rate: makeHandler(mcpOperations.set_hourly_rate),
      list_project_burns: makeHandler(mcpOperations.list_project_burns),
      set_project_budget: makeHandler(mcpOperations.set_project_budget),
      list_spends: makeHandler(mcpOperations.list_spends),
      create_spend: makeHandler(mcpOperations.create_spend),
      update_spend: makeHandler(mcpOperations.update_spend),
      delete_spend: makeHandler(mcpOperations.delete_spend),
    };
  })
);

export const mcpToolsRegistrationsLayer = Layer.merge(
  McpServer.toolkit(MemberMcpToolkit).pipe(
    Layer.provide(memberToolkitHandlersLayer)
  ),
  McpServer.toolkit(AdminMcpToolkit).pipe(
    Layer.provide(adminOnlyVisibility.layer),
    Layer.provide(adminToolkitHandlersLayer)
  )
);
