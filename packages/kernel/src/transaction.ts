import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceId } from "./ids.ts";

interface TransactionShape {
  /** Holds this Workspace's write order until the transaction ends. */
  readonly withTransaction: (
    workspaceId: WorkspaceId
  ) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  /**
   * Runs the effect once the current transaction commits, and drops it if the transaction rolls
   * back. The commit cannot be undone, so the effect cannot fail.
   */
  readonly afterCommit: (effect: Effect.Effect<void>) => Effect.Effect<void>;
}

/**
 * Runs a unit of work atomically. Only `CommandDispatcher` and the User Command Operations open a
 * transaction, and a nested call is a defect. A typed failure or a defect that escapes rolls back
 * all its writes. Infrastructure failures are defects.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
