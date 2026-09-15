import { Context, Deferred, Effect, Layer } from "effect";

export interface TrackerShutdownShape {
  readonly request: Effect.Effect<void>;
  readonly completeResponse: Effect.Effect<void>;
  readonly awaitRequested: Effect.Effect<void>;
}

/** Delays process shutdown until the RPC response has been buffered. */
export class TrackerShutdown extends Context.Service<
  TrackerShutdown,
  TrackerShutdownShape
>()("@recount/desktop/TrackerShutdown") {
  static readonly layer = Layer.effect(
    TrackerShutdown,
    Effect.gen(function* () {
      const ready = yield* Deferred.make<boolean>();
      let requested = false;

      return TrackerShutdown.of({
        request: Effect.sync(() => {
          requested = true;
        }),
        completeResponse: Effect.suspend(() =>
          requested
            ? Deferred.succeed(ready, true).pipe(Effect.asVoid)
            : Effect.void
        ),
        awaitRequested: Deferred.await(ready).pipe(Effect.asVoid),
      });
    })
  );
}
