import { Context, Schema } from "effect";
import type { Effect } from "effect";

export class TransactionError extends Schema.TaggedError<TransactionError>()(
  "transaction/TransactionError",
  { cause: Schema.Unknown }
) {}

interface TransactionShape {
  readonly run: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | TransactionError, R>;
}

/**
 * Runs one command workflow atomically.
 *
 * Implementations define the available atomicity and rollback guarantees.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
