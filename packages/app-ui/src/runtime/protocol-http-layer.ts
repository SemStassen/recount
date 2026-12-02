import { SemVersionFromString } from "@recount/kernel";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { Effect, identity, Layer, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { AtomRegistry } from "effect/reactivity";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { env } from "#env.ts";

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

    const desktopVersion =
      env.VITE_DESKTOP_VERSION === undefined
        ? undefined
        : yield* Schema.encodeEffect(SemVersionFromString)(
            env.VITE_DESKTOP_VERSION
          ).pipe(Effect.orDie);

    return httpClient.pipe(
      HttpClient.mapRequest(
        desktopVersion === undefined
          ? identity
          : HttpClientRequest.setHeader(desktopVersionHeader, desktopVersion)
      ),
      HttpClient.tap((response) =>
        Effect.sync(() => {
          if (response.status === outdatedDesktopStatus) {
            atomRegistry.set(isDesktopOutdatedAtom, true);
          }
        })
      ),
      HttpClient.filterStatusOk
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
