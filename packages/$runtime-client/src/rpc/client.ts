import { AppRpcs } from "@recount/protocol/rpc/v1";
import { Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { AtomRpc } from "effect/unstable/reactivity";
import { RpcClient, RpcSerialization } from "effect/unstable/rpc";

import { config } from "#config.ts";

const ProtocolHttpLayer = RpcClient.layerProtocolHttp({
  url: `${config.BACKEND_URL}/rpc`,
}).pipe(
  Layer.provide(FetchHttpClient.layer),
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
