import type { WorkspaceActor } from "@recount/kernel";
import {
  AppRpcs,
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc";
import { Context, Effect, identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import type { Headers } from "effect/http";
import { AtomRegistry, AtomRpc } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { env } from "#env.ts";

import { appAtomRuntime } from "./atom-runtime.ts";
import { isDesktopOutdatedAtom } from "./is-desktop-outdated-atom.ts";

// The protocol takes its HTTP client from the context, so the desktop version and the refusal
// apply to every RPC request. A refusal marks the whole app outdated.
const httpClientLayer = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* () {
    const httpClient = yield* HttpClient.HttpClient;
    const atomRegistry = yield* AtomRegistry.AtomRegistry;

    return httpClient.pipe(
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
            atomRegistry.set(isDesktopOutdatedAtom, true);
          }
        })
      ),
      HttpClient.filterStatus((status) => status !== outdatedDesktopStatus)
    );
  })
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
  "@recount/app-ui/AppRpcClient",
  {
    group: AppRpcs,
    protocol: (get) =>
      protocolHttpLayer.pipe(
        Layer.provide(Layer.succeed(AtomRegistry.AtomRegistry, get.registry))
      ),
    runtime: appAtomRuntime,
  }
) {}

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type AppRpcOf<Tag extends Rpc.Tag<AppRpc>> = Rpc.ExtractTag<AppRpc, Tag>;

export type WorkspaceRpcTag = {
  [Tag in Rpc.Tag<AppRpc>]: WorkspaceActor extends Rpc.ExtractProvides<
    AppRpc,
    Tag
  >
    ? Tag
    : never;
}[Rpc.Tag<AppRpc>];

export type NonWorkspaceRpcTag = Exclude<Rpc.Tag<AppRpc>, WorkspaceRpcTag>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  AppRpcOf<Tag>
>;

export type RpcResult<Tag extends Rpc.Tag<AppRpc>> = Effect.Effect<
  Rpc.Success<AppRpcOf<Tag>>,
  Rpc.Error<AppRpcOf<Tag>> | RpcClientError.RpcClientError
>;

export interface RpcRequestOptions {
  readonly headers?: Headers.Input | undefined;
}

export class AppRpcRequest extends Context.Service<
  AppRpcRequest,
  {
    readonly [Tag in Rpc.Tag<AppRpc>]: (
      payload: RpcPayload<Tag>,
      options?: RpcRequestOptions
    ) => RpcResult<Tag>;
  }
>()("@recount/app-ui/AppRpcRequest") {
  static readonly layer = Layer.effect(
    AppRpcRequest,
    RpcClient.make(AppRpcs)
  ).pipe(Layer.provide(protocolHttpLayer));
}
