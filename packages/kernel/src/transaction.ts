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
 * Runs a workflow atomically, including workflows called by another module.
 * Nested calls must participate in the outer atomic scope, not commit independently.
 * A failure escaping the outer call rolls back all participating writes.
 *
 * Implementations define the available atomicity and rollback guarantees.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
