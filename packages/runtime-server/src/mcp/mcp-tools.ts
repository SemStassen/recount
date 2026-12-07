import { WorkspaceActor } from "@recount/kernel";
import type { OauthScope } from "@recount/kernel";
import { Duration, Effect, Layer, Schema, Struct } from "effect";
import { McpServer, Tool, Toolkit } from "effect/ai";

import type { CodeExecutor } from "#code-executor";
import type { WorkspaceExecutionDependencies } from "#execution";
import type { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import { checkMcpCall } from "./mcp-auth.ts";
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

/** The tools need only `read`. Each MCP Operation inside `execute` checks its own scope. */
export const mcpToolOauthScope = "read" satisfies OauthScope;

export const McpToolName = Schema.Literals(
  Struct.keys(RecountMcpToolkit.tools)
);

const mcpToolHandlersLayer = RecountMcpToolkit.toLayer(
  Effect.gen(function* () {
    const executionServices = yield* Effect.context<
      WorkspaceExecutionDependencies | CodeExecutor | McpCallRateLimit
    >();

    return {
      search: (input) => searchMcpOperations(input),

      execute: (input) =>
        checkMcpCall(mcpToolOauthScope).pipe(
          Effect.andThen(executeCode(input)),
          Effect.provide(executionServices)
        ),
    };
  })
);

export const mcpToolsRegistrationsLayer = McpServer.toolkit(
  RecountMcpToolkit
).pipe(Layer.provide(mcpToolHandlersLayer));
