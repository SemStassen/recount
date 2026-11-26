import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/middleware";
import { SyncRpcs } from "@recount/protocol/rpc/sync";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { protocolHttpLayer } from "#runtime/app-rpc-client.ts";

const syncRpcs = SyncRpcs.middleware(RpcErrorBoundaryMiddleware);

type SyncPushRpc = Rpc.ExtractTag<RpcGroup.Rpcs<typeof syncRpcs>, "sync/push">;

export type SyncPushFailure =
  | Rpc.Error<SyncPushRpc>
  | RpcClientError.RpcClientError;

interface SyncPushClientShape {
  readonly push: (
    payload: Rpc.Payload<SyncPushRpc>,
    options: { readonly headers: Headers.Input }
  ) => Effect.Effect<Rpc.Success<SyncPushRpc>, SyncPushFailure>;
}

/** Sends `sync/push`, which only the outbox calls. */
export class SyncPushClient extends Context.Service<
  SyncPushClient,
  SyncPushClientShape
>()("@recount/app-ui/SyncPushClient") {
  static readonly layer = Layer.effect(
    SyncPushClient,
    Effect.gen(function* () {
      const client = yield* RpcClient.make(syncRpcs);

      return SyncPushClient.of({
        push: (payload, options) => client["sync/push"](payload, options),
      });
    })
  ).pipe(Layer.provide(protocolHttpLayer));
}
