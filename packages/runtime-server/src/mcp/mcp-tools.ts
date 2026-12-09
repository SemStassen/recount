import { TooManyRequestsError, WorkspaceActor } from "@recount/kernel";
import type { Context } from "effect";
import { Effect, Layer } from "effect";
import { McpServer, Toolkit } from "effect/ai";

import { withWorkspaceExecution } from "#execution";
import type { WorkspaceExecutionDependencies } from "#execution";
import { RateLimits } from "#rate-limits";

import {
  mcpToolDefinitions,
  isMcpToolVisible,
} from "./mcp-tool-definitions.ts";
import { internalToolError, toMcpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";

type McpToolServerServices = RateLimits | WorkspaceExecutionDependencies;

const McpToolkit = Toolkit.make(
  ...Object.values(mcpToolDefinitions).map((operation) => operation.tool)
);

const roleToolVisibility = McpServer.visibility(
  Effect.fnUntraced(function* ({ target }: McpServer.MiddlewareOptions) {
    const workspaceActor = yield* WorkspaceActor;

    return isMcpToolVisible(target, workspaceActor.role);
  })
);

const runMcpTool = Effect.fnUntraced(
  function* <A, R>(
    toolName: string,
    serverContext: Context.Context<McpToolServerServices>,
    execute: Effect.Effect<A, McpToolDomainError, R>
  ) {
    const workspaceActor = yield* WorkspaceActor;
    const rateLimits = yield* RateLimits;

    const isAllowed = yield* rateLimits.allows(
      "mcpCall",
      workspaceActor.workspaceMemberId
    );

    if (!isAllowed) {
      return yield* new TooManyRequestsError();
    }

    return yield* withWorkspaceExecution(execute);
  },
  (effect, toolName, serverContext) =>
    effect.pipe(
      Effect.provide(serverContext),
      Effect.withSpan(`Mcp.Tool.${toolName}`),
      Effect.mapError(toMcpToolError),
      Effect.catchDefect((defect) =>
        Effect.logError("MCP tool defect", { tool: toolName, defect }).pipe(
          Effect.andThen(Effect.fail(internalToolError))
        )
      )
    )
);

const mcpToolkitHandlersLayer = McpToolkit.toLayer(
  Effect.gen(function* () {
    const serverContext = yield* Effect.context<McpToolServerServices>();

    const makeHandler =
      <Params, A, R>(operation: {
        readonly name: string;
        readonly run: (
          params: Params
        ) => Effect.Effect<A, McpToolDomainError, R>;
      }) =>
      (params: Params) =>
        runMcpTool(operation.name, serverContext, operation.run(params));

    return {
      list_time_entries: makeHandler(mcpToolDefinitions.list_time_entries),
      create_time_entry: makeHandler(mcpToolDefinitions.create_time_entry),
      update_time_entry: makeHandler(mcpToolDefinitions.update_time_entry),
      delete_time_entry: makeHandler(mcpToolDefinitions.delete_time_entry),
      list_projects: makeHandler(mcpToolDefinitions.list_projects),
      get_project: makeHandler(mcpToolDefinitions.get_project),
      create_project: makeHandler(mcpToolDefinitions.create_project),
      update_project: makeHandler(mcpToolDefinitions.update_project),
      archive_project: makeHandler(mcpToolDefinitions.archive_project),
      unarchive_project: makeHandler(mcpToolDefinitions.unarchive_project),
      delete_project: makeHandler(mcpToolDefinitions.delete_project),
      list_clients: makeHandler(mcpToolDefinitions.list_clients),
      get_client: makeHandler(mcpToolDefinitions.get_client),
      create_client: makeHandler(mcpToolDefinitions.create_client),
      update_client: makeHandler(mcpToolDefinitions.update_client),
      archive_client: makeHandler(mcpToolDefinitions.archive_client),
      unarchive_client: makeHandler(mcpToolDefinitions.unarchive_client),
      delete_client: makeHandler(mcpToolDefinitions.delete_client),
      list_activities: makeHandler(mcpToolDefinitions.list_activities),
      get_activity: makeHandler(mcpToolDefinitions.get_activity),
      create_activity: makeHandler(mcpToolDefinitions.create_activity),
      update_activity: makeHandler(mcpToolDefinitions.update_activity),
      archive_activity: makeHandler(mcpToolDefinitions.archive_activity),
      unarchive_activity: makeHandler(mcpToolDefinitions.unarchive_activity),
      delete_activity: makeHandler(mcpToolDefinitions.delete_activity),
      get_billing: makeHandler(mcpToolDefinitions.get_billing),
      set_hourly_rate: makeHandler(mcpToolDefinitions.set_hourly_rate),
      list_project_burns: makeHandler(mcpToolDefinitions.list_project_burns),
      set_project_budget: makeHandler(mcpToolDefinitions.set_project_budget),
      list_spends: makeHandler(mcpToolDefinitions.list_spends),
      create_spend: makeHandler(mcpToolDefinitions.create_spend),
      update_spend: makeHandler(mcpToolDefinitions.update_spend),
      delete_spend: makeHandler(mcpToolDefinitions.delete_spend),
      get_self_workspace_member: makeHandler(
        mcpToolDefinitions.get_self_workspace_member
      ),
      list_workspace_members: makeHandler(
        mcpToolDefinitions.list_workspace_members
      ),
    };
  })
);

export const mcpToolsLayer = McpServer.toolkit(McpToolkit).pipe(
  Layer.provide(roleToolVisibility.layer),
  Layer.provide(mcpToolkitHandlersLayer)
);
