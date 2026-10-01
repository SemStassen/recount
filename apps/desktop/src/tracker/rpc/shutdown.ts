import { Context, Deferred, Effect, Layer } from "effect";

export interface RpcShutdownShape {
  readonly request: Effect.Effect<void>;
  readonly withResponse: <A, E, R>(
    response: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
  readonly awaitRequested: Effect.Effect<void>;
}

const CurrentShutdownResponse = Context.Reference<Effect.Effect<void>>(
  "@recount/desktop/CurrentShutdownResponse",
  {
    defaultValue: () =>
      Effect.die(new Error("RPC shutdown requires a response lifetime.")),
  }
);

/** Delays process shutdown until the response that requested it has been buffered. */
export class RpcShutdown extends Context.Service<
  RpcShutdown,
  RpcShutdownShape
>()("@recount/desktop/TrackerShutdown") {
  static readonly layer = Layer.effect(
    RpcShutdown,
    Effect.gen(function* () {
      const ready = yield* Deferred.make<boolean>();

      return RpcShutdown.of({
        request: Effect.gen(function* () {
          const request = yield* CurrentShutdownResponse;

          yield* request;
        }),
        withResponse: (response) =>
          Effect.suspend(() => {
            let requested = false;

            return response.pipe(
              Effect.tap(() =>
                requested
                  ? Deferred.succeed(ready, true).pipe(Effect.asVoid)
                  : Effect.void
              ),
              Effect.provideService(
                CurrentShutdownResponse,
                Effect.sync(() => {
                  requested = true;
                })
              )
            );
          }),
        awaitRequested: Deferred.await(ready).pipe(Effect.asVoid),
      });
    })
  );
}
