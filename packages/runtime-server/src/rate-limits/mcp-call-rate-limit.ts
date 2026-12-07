import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

interface McpCallRateLimitShape {
  /** False once the Workspace Member has used up the limit for `execute` runs and MCP Operations. */
  readonly allows: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<boolean>;
}

/** MCP requires servers to rate limit tool calls: https://modelcontextprotocol.io/specification/2026-07-28/server/tools#security-considerations */
export class McpCallRateLimit extends Context.Service<
  McpCallRateLimit,
  McpCallRateLimitShape
>()("@recount/runtime-server/McpCallRateLimit") {}
