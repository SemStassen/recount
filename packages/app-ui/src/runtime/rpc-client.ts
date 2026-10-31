import { AppRpcs, desktopVersionHeader } from "@recount/protocol/rpc/v1";
import { identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { AtomRpc } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { env } from "#env.ts";

const protocolHttpLayer = RpcClient.layerProtocolHttp({
  url: `${env.VITE_BACKEND_URL}/rpc`,
  transformClient: HttpClient.mapRequest(
    env.VITE_DESKTOP_VERSION === undefined
      ? identity
      : HttpClientRequest.setHeader(
          desktopVersionHeader,
          env.VITE_DESKTOP_VERSION
        )
  ),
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
    protocol: protocolHttpLayer,
  }
) {
  static readonly layer = Layer.effect(
    AppRpcClient,
    RpcClient.make(AppRpcs, { flatten: true })
  ).pipe(Layer.provide(protocolHttpLayer));
}
