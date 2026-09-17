import type {
  ActivitySummary,
  ActivitySummaryQuery,
} from "@recount/interface/platform";
import { Context, Effect, Exit, Fiber, Layer, Scope } from "effect";

import { ScreenpipeError } from "./screenpipe/errors.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

interface CollectorOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly serialize: <A, E>(
    operation: Effect.Effect<A, E>
  ) => Effect.Effect<A, E>;
  readonly onExit: Effect.Effect<void>;
}

/**
 * Private resource owner. The coordinator serializes start, stop, and query acquisition.
 * Exit handling crosses that same serialization point before checking session identity.
 */
export class Collector extends Context.Service<
  Collector,
  {
    readonly start: Effect.Effect<void, ScreenpipeError>;
    readonly stop: Effect.Effect<void>;
    readonly forkQuery: (
      query?: ActivitySummaryQuery
    ) => Effect.Effect<
      Fiber.Fiber<ActivitySummary, ScreenpipeError>,
      ScreenpipeError
    >;
  }
>()("@recount/desktop/Collector") {
  static readonly layer = <E>({
    acquireSession,
    serialize,
    onExit,
  }: CollectorOptions<E>) =>
    Layer.effect(
      Collector,
      Effect.gen(function* () {
        const owner = yield* Effect.scope;

        let active:
          | {
              readonly scope: Scope.Closeable;
              readonly monitor: Fiber.Fiber<void>;
              readonly session: ScreenpipeSession;
            }
          | undefined;

        const stop = Effect.gen(function* () {
          const previous = active;
          active = undefined;

          if (previous !== undefined) {
            yield* Fiber.interrupt(previous.monitor);
            yield* Scope.close(previous.scope, Exit.void);
          }
        }).pipe(Effect.uninterruptible);

        const start = Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            const sessionScope = yield* Scope.fork(owner);

            const session = yield* restore(
              acquireSession.pipe(
                Effect.provideService(Scope.Scope, sessionScope)
              )
            ).pipe(
              Effect.mapError((cause) => new ScreenpipeError({ cause })),
              Effect.onExit((exit) =>
                Exit.isFailure(exit)
                  ? Scope.close(sessionScope, exit)
                  : Effect.void
              )
            );

            const monitor = yield* session.waitForExit.pipe(
              Effect.exit,
              Effect.flatMap((exit) =>
                serialize(
                  Effect.gen(function* () {
                    // An old child's exit must not affect its replacement or a deliberate stop.
                    if (active?.scope !== sessionScope) {
                      return;
                    }

                    active = undefined;
                    yield* Effect.logError(
                      "[tracker] Screenpipe exited unexpectedly.",
                      exit
                    );
                    yield* Scope.close(sessionScope, exit);
                    yield* onExit;
                  }).pipe(Effect.uninterruptible)
                )
              ),
              Effect.catchCause((cause) =>
                Effect.logError(
                  "[tracker] failed to clean up Screenpipe.",
                  cause
                )
              ),
              Effect.interruptible,
              Effect.forkIn(owner)
            );

            active = { scope: sessionScope, monitor, session };
          })
        );

        // Acquire under the coordinator lock, then await outside it. Stopping closes
        // the session scope and cancels its queries without waiting for their callers.
        const forkQuery = (query?: ActivitySummaryQuery) =>
          Effect.suspend(() =>
            active === undefined
              ? Effect.fail(
                  new ScreenpipeError({ cause: "Collector is not running" })
                )
              : active.session
                  .getActivitySummary(query)
                  .pipe(Effect.forkIn(active.scope))
          );

        return Collector.of({ start, stop, forkQuery });
      })
    );
}
