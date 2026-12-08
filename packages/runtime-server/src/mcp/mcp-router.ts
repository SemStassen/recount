import { Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";

import { makeMcpAuthMiddleware } from "./mcp-auth.ts";
import { mcpToolsRegistrationsLayer } from "./mcp-tools.ts";

export const makeMcpRouterLayer = (options?: {
  readonly allowedOrigins?: ReadonlyArray<string>;
}) =>
  McpServer.layerHttpRequestScoped({
    name: "recount",
    version: "0.1.0",
    path: "/mcp",
    protocols: [McpProtocol.v2026_07_28],
    allowedOrigins: options?.allowedOrigins,
    registrations: mcpToolsRegistrationsLayer,
  }).pipe(Layer.provide(makeMcpAuthMiddleware(options).layer));
