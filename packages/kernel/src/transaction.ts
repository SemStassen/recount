import { Context } from "effect";
import type { Effect } from "effect";

interface TransactionShape {
  readonly run: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
}

/**
 * Runs a workflow atomically, including workflows called by another module.
 * Nested calls must participate in the outer atomic scope, not commit independently.
 * A typed failure or defect escaping the outer call rolls back all participating writes.
 * Infrastructure failures are defects; the typed channel preserves workflow failures.
 *
 * Implementations define the available atomicity and rollback guarantees.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
