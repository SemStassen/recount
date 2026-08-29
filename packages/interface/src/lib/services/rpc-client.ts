import { AppRpcs } from "@recount/protocol/rpc/v1";
import { Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { AtomRpc } from "effect/unstable/reactivity";
import { RpcClient, RpcSerialization } from "effect/unstable/rpc";

import { env } from "#/env.ts";

/** AtomRpc requires an explicit cache-key payload for a Schema.Void RPC. */
export const voidPayload = undefined;

const ProtocolHttpLayer = RpcClient.layerProtocolHttp({
  url: `${env.VITE_SERVER_URL}/rpc`,
}).pipe(
  Layer.provide(
    FetchHttpClient.layer.pipe(
      Layer.provideMerge(
        Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" })
      )
    )
  ),
  Layer.provide(RpcSerialization.layerNdjson)
);

export class AppRpcClient extends AtomRpc.Service<AppRpcClient>()(
  "@recount/AppRpcClient",
  {
    group: AppRpcs,
    protocol: ProtocolHttpLayer,
  }
) {
  static readonly layer = Layer.effect(
    AppRpcClient,
    RpcClient.make(AppRpcs, { flatten: true })
  ).pipe(Layer.provide(ProtocolHttpLayer));
}
