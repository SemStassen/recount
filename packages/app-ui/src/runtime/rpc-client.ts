import {
  AppRpcs,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/v1";
import { Effect, flow, identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { AtomRpc } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { env } from "#env.ts";

// The protocol takes its HTTP client from the context, so the desktop version and the refusal
// status apply to every RPC request.
const httpClientLayer = Layer.effect(
  HttpClient.HttpClient,
  HttpClient.HttpClient.pipe(
    Effect.map(
      flow(
        HttpClient.mapRequest(
          env.VITE_DESKTOP_VERSION === undefined
            ? identity
            : HttpClientRequest.setHeader(
                desktopVersionHeader,
                env.VITE_DESKTOP_VERSION
              )
        ),
        HttpClient.filterStatus((status) => status !== outdatedDesktopStatus)
      )
    )
  )
).pipe(
  Layer.provide(
    FetchHttpClient.layer.pipe(
      Layer.provideMerge(
        Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" })
      )
    )
  )
);

const protocolHttpLayer = RpcClient.layerProtocolHttp({
  url: `${env.VITE_BACKEND_URL}/rpc`,
}).pipe(
  Layer.provide(httpClientLayer),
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
