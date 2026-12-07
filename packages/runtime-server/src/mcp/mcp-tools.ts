import { WorkspaceActor } from "@recount/kernel";
import type { WorkspaceActorShape, WorkspacePermission } from "@recount/kernel";
import { Duration, Effect, Layer, Record, Schema, Struct } from "effect";
import { McpServer, Tool, Toolkit } from "effect/ai";

import type { McpResource } from "#auth";
import type { CodeExecutor } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { RateLimits } from "#rate-limits";

import { checkMcpCall, isOffered, oauthScopeOf } from "./mcp-auth.ts";
import {
  ExecuteInput,
  ExecuteOutput,
  executeCode,
  maxMcpOperationsPerRun,
  maxRunDuration,
} from "./mcp-execute.ts";
import {
  mcpOperationsNamespace,
  SearchInput,
  SearchOutput,
  searchMcpOperations,
} from "./mcp-search.ts";
import { McpToolError } from "./mcp-tool-errors.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

const SearchTool = Tool.make("search", {
  description: `Find Recount operations that execute code can call as ${mcpOperationsNamespace}.<operation>(input). Returns their TypeScript declarations.`,
  parameters: SearchInput,
  success: SearchOutput,
  dependencies: [WorkspaceActor, RequestedMcpResource],
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.OpenWorld, false);

const ExecuteTool = Tool.make("execute", {
  description: `Run JavaScript that calls Recount operations as ${mcpOperationsNamespace}.<operation>(input). Call search first to get the declarations. A run calls at most ${maxMcpOperationsPerRun} operations and stops after ${Duration.toSeconds(maxRunDuration)} seconds. The code has no network access. Recount does not delete over MCP.`,
  parameters: ExecuteInput,
  success: ExecuteOutput,
  failure: McpToolError,
  dependencies: [WorkspaceActor, RequestedMcpResource],
})
  .annotate(Tool.Destructive, false)
  .annotate(Tool.OpenWorld, false);

const RecountMcpToolkit = Toolkit.make(SearchTool, ExecuteTool);

type RecountMcpToolName = keyof typeof RecountMcpToolkit.tools;

/** The tools need no permission themselves. Each MCP Operation inside `execute` checks its own. */
const mcpToolPermissions: Record<
  RecountMcpToolName,
  ReadonlyArray<WorkspacePermission>
> = {
  search: [],
  execute: [],
};

export const mcpToolRequirements = Record.map(
  mcpToolPermissions,
  (permissions) => ({ permissions, oauthScope: oauthScopeOf(permissions) })
);

export const McpToolName = Schema.Literals(Struct.keys(mcpToolRequirements));

export const isMcpToolOffered = (
  toolName: RecountMcpToolName,
  actor: WorkspaceActorShape,
  mcpResource: McpResource
) => isOffered(mcpToolPermissions[toolName], actor, mcpResource);

const mcpToolHandlersLayer = RecountMcpToolkit.toLayer(
  Effect.gen(function* () {
    const executionServices = yield* Effect.context<
      WorkspaceExecutionDependencies | CodeExecutor | RateLimits
    >();

    return {
      search: (input) => searchMcpOperations(input),

      execute: (input) =>
        checkMcpCall(mcpToolRequirements.execute.oauthScope).pipe(
          Effect.andThen(executeCode(input)),
          Effect.provide(executionServices)
        ),
    };
  })
);

const isMcpToolName = Schema.is(McpToolName);

const toolVisibility = McpServer.visibility(({ target }) =>
  Effect.gen(function* () {
    const workspaceActor = yield* WorkspaceActor;
    const requestedMcpResource = yield* RequestedMcpResource;

    return (
      isMcpToolName(target) &&
      isMcpToolOffered(target, workspaceActor, requestedMcpResource)
    );
  })
);

export const mcpToolsRegistrationsLayer = McpServer.toolkit(
  RecountMcpToolkit
).pipe(
  Layer.provide(toolVisibility.layer),
  Layer.provide(mcpToolHandlersLayer)
);
