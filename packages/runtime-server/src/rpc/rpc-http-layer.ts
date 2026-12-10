import { AppRpcs } from "@recount/protocol/rpc";
import { Layer } from "effect";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { appRpcHandlersLayer } from "./app-rpc-handlers.ts";
import { sessionRpcMiddlewareLayer } from "./middleware/session.ts";

export const rpcHttpLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(Layer.merge(appRpcHandlersLayer, sessionRpcMiddlewareLayer))
);
