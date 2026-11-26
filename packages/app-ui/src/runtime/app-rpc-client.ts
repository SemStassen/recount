import { ActionCommand } from "@recount/domain/command";
import { AppRpcs } from "@recount/protocol/rpc";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { Effect, identity, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { AtomRegistry, AtomRpc } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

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

export class AppRpcClient extends AtomRpc.Service<AppRpcClient>()(
  "@recount/app-ui/AppRpcClient",
  {
    group: atomRpcs,
    protocol: (get) =>
      protocolHttpLayer.pipe(
        Layer.provide(Layer.succeed(AtomRegistry.AtomRegistry, get.registry))
      ),
    runtime: appAtomRuntime,
  }
) {}
