import {
  AppRpcs,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/v1";
import { Effect, flow, identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { AtomRpc } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { appAtomRegistry } from "#atoms/registry.ts";
import { env } from "#env.ts";

import { isDesktopOutdatedAtom } from "./desktop-version.ts";

// The protocol takes its HTTP client from the context, so the desktop version and the refusal
// apply to every RPC request. A refusal marks the whole app outdated.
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
        HttpClient.tap((response) =>
          Effect.sync(() => {
            if (response.status === outdatedDesktopStatus) {
              appAtomRegistry.set(isDesktopOutdatedAtom, true);
            }
          })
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
