import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

interface McpCallRateLimitShape {
  /** False once the Workspace Member has used up the limit for `execute` runs and MCP Operations. */
  readonly allows: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<boolean>;
}

export class McpCallRateLimit extends Context.Service<
  McpCallRateLimit,
  McpCallRateLimitShape
>()("@recount/runtime-server/McpCallRateLimit") {}
