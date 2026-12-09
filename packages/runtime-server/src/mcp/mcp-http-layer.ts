import { Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";

import { mcpAuthMiddlewareLayer } from "./mcp-auth.ts";
import { mcpToolsLayer } from "./mcp-tools.ts";

export const mcpHttpLayer = (allowedOrigins: ReadonlyArray<string>) =>
  McpServer.layerHttpRequestScoped({
    name: "recount",
    version: "0.1.0",
    path: "/mcp",
    protocols: [McpProtocol.v2026_07_28],
    allowedOrigins,
    registrations: mcpToolsLayer,
  }).pipe(Layer.provide(mcpAuthMiddlewareLayer(allowedOrigins)));
