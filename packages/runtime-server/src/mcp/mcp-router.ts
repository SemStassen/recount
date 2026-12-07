import { Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";

import { mcpAuthMiddleware } from "./mcp-auth.ts";
import { mcpToolsRegistrationsLayer } from "./mcp-tools.ts";

export const mcpRouterLayer = McpServer.layerHttpRequestScoped({
  name: "recount",
  version: "0.1.0",
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: mcpToolsRegistrationsLayer,
}).pipe(Layer.provide(mcpAuthMiddleware.layer));
