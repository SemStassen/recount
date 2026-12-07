import type { McpResource } from "@recount/protocol/oauth";
import { Context } from "effect";

/** The MCP resource that the request reached. Its auth middleware provides it beside the `WorkspaceActor`. */
export class RequestedMcpResource extends Context.Service<
  RequestedMcpResource,
  McpResource
>()("@recount/runtime-server/RequestedMcpResource") {}
