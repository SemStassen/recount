import { Context } from "effect";

import type { McpResource } from "#auth";

/** The MCP resource that the request reached. Its auth middleware provides it beside the `WorkspaceActor`. */
export class RequestedMcpResource extends Context.Service<
  RequestedMcpResource,
  McpResource
>()("@recount/runtime-server/RequestedMcpResource") {}
