import { ActionCommand } from "@recount/domain/command";
import { AppRpcs } from "@recount/protocol/rpc";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { Context, Effect, identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import type { Headers } from "effect/http";
import { AtomRegistry, AtomRpc } from "effect/reactivity";
import type { Atom } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { env } from "#env.ts";

import { appAtomRuntime } from "./atom-runtime.ts";
import { isDesktopOutdatedAtom } from "./is-desktop-outdated-atom.ts";

// The protocol takes its HTTP client from the context, so the desktop version and the refusal
// apply to every RPC request. A refusal marks the whole app outdated. The RPC server answers each
// RPC with 200, so the body of a 5xx, such as a gateway page, holds no RPC responses. It fails here
// with its status, before the protocol decodes the body, so the retry classifier can read it.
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
      HttpClient.filterStatus(
        (status) => status !== outdatedDesktopStatus && status < 500
      )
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

export const protocolHttpLayer = RpcClient.layerProtocolHttp({
  url: `${env.VITE_BACKEND_URL}/rpc`,
}).pipe(
  Layer.provide(httpClientLayer),
  Layer.provide(RpcSerialization.layerNdjson)
);

// A Workspace Command goes only through CommandClient in command/, which makes its envelope once
// and retries it, so this client has no RPC that carries one.
const atomRpcs = AppRpcs.omit(
  "sync/push",
  ...ActionCommand.members.map((command) => command.tag)
);

/** The RPCs that atoms call. */
export type AppRpc = RpcGroup.Rpcs<typeof atomRpcs>;

const atomProtocolHttpLayer = (get: Atom.AtomContext) =>
  protocolHttpLayer.pipe(
    Layer.provide(Layer.succeed(AtomRegistry.AtomRegistry, get.registry))
  );

export class AppRpcClient extends AtomRpc.Service<AppRpcClient>()(
  "@recount/app-ui/AppRpcClient",
  {
    group: atomRpcs,
    protocol: atomProtocolHttpLayer,
    runtime: appAtomRuntime,
  }
) {}

type AppRpcTag = Rpc.Tag<AppRpc>;

// Keyed by tag, so a generic tag indexes one RPC; `Rpc.ExtractTag` would resolve to all of them.
type AppRpcsByTag = { readonly [R in AppRpc as R["_tag"]]: R };

export type AppRpcPayload<Tag extends AppRpcTag> = Rpc.PayloadConstructor<
  AppRpcsByTag[Tag]
>;

export type AppRpcResult<Tag extends AppRpcTag> = Rpc.Success<
  AppRpcsByTag[Tag]
>;

export type AppRpcFailure<Tag extends AppRpcTag> =
  | Rpc.Error<AppRpcsByTag[Tag]>
  | RpcClientError.RpcClientError;

export interface AppRpcCallOptions {
  readonly headers?: Headers.Input;
}

/** One RPC call for each RPC that atoms call, under its tag. */
type AppRpcCalls = {
  readonly [Tag in AppRpcTag]: (
    payload: AppRpcPayload<Tag>,
    options: AppRpcCallOptions
  ) => Effect.Effect<AppRpcResult<Tag>, AppRpcFailure<Tag>>;
};

interface MutationRpcClientShape {
  readonly send: <Tag extends AppRpcTag>(
    tag: Tag,
    payload: AppRpcPayload<Tag>,
    options: AppRpcCallOptions
  ) => Effect.Effect<AppRpcResult<Tag>, AppRpcFailure<Tag>>;
}

/**
 * Sends an RPC of `AppRpcClient` by a generic tag, which the flat `AppRpcClient` does not accept,
 * so `rpcMutation` takes only the tag.
 */
export class MutationRpcClient extends Context.Service<
  MutationRpcClient,
  MutationRpcClientShape
>()("@recount/app-ui/MutationRpcClient") {
  static readonly layer = Layer.effect(
    MutationRpcClient,
    Effect.gen(function* () {
      const appRpcCalls: AppRpcCalls = yield* RpcClient.make(atomRpcs);

      return MutationRpcClient.of({
        send: (tag, payload, options) => appRpcCalls[tag](payload, options),
      });
    })
  );

  static readonly runtime = appAtomRuntime((get) =>
    MutationRpcClient.layer.pipe(Layer.provide(atomProtocolHttpLayer(get)))
  );
}
