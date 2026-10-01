import { Context, Deferred, Effect, Layer } from "effect";

export interface RpcShutdownShape {
  readonly request: Effect.Effect<void>;
  readonly markResponseBuffered: Effect.Effect<void>;
  readonly awaitRequested: Effect.Effect<void>;
}

/** Delays process shutdown until the RPC response has been buffered. */
export class RpcShutdown extends Context.Service<
  RpcShutdown,
  RpcShutdownShape
>()("@recount/desktop/TrackerShutdown") {
  static readonly layer = Layer.effect(
    RpcShutdown,
    Effect.gen(function* () {
      const ready = yield* Deferred.make<boolean>();
      let requested = false;

      return RpcShutdown.of({
        request: Effect.sync(() => {
          requested = true;
        }),
        markResponseBuffered: Effect.suspend(() =>
          requested
            ? Deferred.succeed(ready, true).pipe(Effect.asVoid)
            : Effect.void
        ),
        awaitRequested: Deferred.await(ready).pipe(Effect.asVoid),
      });
    })
  );
}
