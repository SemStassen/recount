import type { RecordedActivitySummaryQuery } from "@recount/app-ui/host";
import { Cause, Effect, Exit, Fiber, Scope } from "effect";

import type { RecordedActivityEvidenceQuery } from "../shared/recorded-activity-contracts.ts";
import { ScreenpipeError } from "./screenpipe/errors.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

interface CollectorOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly serialize: <A, E>(
    operation: Effect.Effect<A, E>
  ) => Effect.Effect<A, E>;
  readonly onReady: Effect.Effect<void>;
  readonly onExit: Effect.Effect<void>;
}

/** Owns pending acquisition and the active session; only publication needs the recorder lock. */
export const acquireCollector = Effect.fn("desktop/acquireCollector")(
  function* <E>({
    acquireSession,
    serialize,
    onReady,
    onExit,
  }: CollectorOptions<E>) {
    const owner = yield* Effect.scope;

    let pending:
      | { readonly scope: Scope.Closeable; worker?: Fiber.Fiber<void> }
      | undefined;

    let active:
      | {
          readonly scope: Scope.Closeable;
          readonly monitor: Fiber.Fiber<void>;
          readonly session: ScreenpipeSession;
        }
      | undefined;

    const stop = Effect.gen(function* () {
      const starting = pending;
      const previous = active;
      pending = undefined;
      active = undefined;

      if (starting !== undefined) {
        if (starting.worker !== undefined) {
          yield* Fiber.interrupt(starting.worker);
        }

        yield* Scope.close(starting.scope, Exit.void);
      }

      if (previous !== undefined) {
        yield* Fiber.interrupt(previous.monitor);
        yield* Scope.close(previous.scope, Exit.void);
      }
    }).pipe(Effect.uninterruptible);

    // Called under the recorder lock. Acquisition runs outside it and remains
    // cancellable even while readiness or a permission prompt is pending.
    const start = Effect.gen(function* () {
      const sessionScope = yield* Scope.fork(owner);
      const attempt: NonNullable<typeof pending> = { scope: sessionScope };
      pending = attempt;

      const worker = yield* acquireSession.pipe(
        Effect.provideService(Scope.Scope, sessionScope),
        Effect.exit,
        Effect.flatMap((result) => {
          if (Exit.isFailure(result) && Cause.hasInterruptsOnly(result.cause)) {
            return Effect.void;
          }

          return serialize(
            Effect.gen(function* () {
              if (pending !== attempt) {
                return;
              }

              pending = undefined;

              if (Exit.isFailure(result)) {
                yield* Scope.close(sessionScope, result);
                yield* Effect.logError(
                  "[recorder] failed to start Screenpipe.",
                  result.cause
                );
                yield* onExit;

                return;
              }

              const session = result.value;

              const monitor = yield* session.waitForExit.pipe(
                Effect.exit,
                Effect.flatMap((exit) =>
                  serialize(
                    Effect.gen(function* () {
                      if (active?.scope !== sessionScope) {
                        return;
                      }

                      active = undefined;
                      yield* Effect.logError(
                        "[recorder] Screenpipe exited unexpectedly.",
                        exit
                      );
                      yield* Scope.close(sessionScope, exit);
                      yield* onExit;
                    }).pipe(Effect.uninterruptible)
                  )
                ),
                Effect.catchCause((cause) =>
                  Effect.logError(
                    "[recorder] failed to clean up Screenpipe.",
                    cause
                  )
                ),
                Effect.interruptible,
                Effect.forkIn(owner)
              );

              active = { scope: sessionScope, monitor, session };
              yield* onReady;
            }).pipe(Effect.uninterruptible)
          );
        }),
        Effect.ensuring(
          Effect.suspend(() =>
            active?.scope === sessionScope
              ? Effect.void
              : Scope.close(sessionScope, Exit.void)
          )
        ),
        Effect.interruptible,
        Effect.forkIn(owner)
      );

      attempt.worker = worker;

      return worker;
    });

    // Queries are acquired under the recorder lock and awaited outside it.
    const forkQuery = (query: RecordedActivitySummaryQuery) =>
      Effect.suspend(() =>
        active === undefined
          ? Effect.fail(
              new ScreenpipeError({ cause: "Collector is not running" })
            )
          : active.session
              .getRecordedActivitySummary(query)
              .pipe(Effect.forkIn(active.scope))
      );

    const forkEvidenceQuery = (query: RecordedActivityEvidenceQuery) =>
      Effect.suspend(() =>
        active === undefined
          ? Effect.fail(
              new ScreenpipeError({ cause: "Collector is not running" })
            )
          : active.session
              .getRecordedActivityEvidence(query)
              .pipe(Effect.forkIn(active.scope))
      );

    return { start, stop, forkQuery, forkEvidenceQuery };
  }
);
