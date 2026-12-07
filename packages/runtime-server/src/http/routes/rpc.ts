import { SemVersion } from "@recount/kernel";
import { AppRpcs, McpRpcs } from "@recount/protocol/rpc";
import { Layer } from "effect";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { appRpcHandlersLayer } from "#rpc";
import { appDoorRpcMiddlewareLayer } from "#rpc/app-door";
import { mcpDoorRpcMiddlewareLayer } from "#rpc/mcp-door";
import { SessionAuthentication } from "#rpc/session-authentication";

import { desktopVersionMiddleware } from "../desktop-version-middleware.ts";

/**
 * The oldest desktop build the server serves. Raise it after a release that older builds cannot
 * follow, or to retire a faulty build. A server deploy applies it; no desktop release is needed.
 */
const minimumDesktopVersion = SemVersion.make({ major: 0, minor: 1, patch: 0 });

const appDoorRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(desktopVersionMiddleware(minimumDesktopVersion).layer),
  Layer.provide(
    appDoorRpcMiddlewareLayer.pipe(Layer.provide(SessionAuthentication.layer))
  )
);

const mcpDoorRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof McpRpcs>>({
  group: McpRpcs,
  path: "/rpc/mcp",
  protocol: "http",
}).pipe(Layer.provide(mcpDoorRpcMiddlewareLayer));

/** One door for each Surface. The path decides the door, because an RPC message can carry its own headers. */
export const rpcRouterLayer = Layer.merge(
  appDoorRoutesLayer,
  mcpDoorRoutesLayer
).pipe(
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(appRpcHandlersLayer)
);
