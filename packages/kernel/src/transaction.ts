import { Context, Schema } from "effect";
import type { Effect } from "effect";

import type { WorkspaceId } from "./ids.ts";

export class WorkspaceBusyError extends Schema.TaggedError<WorkspaceBusyError>()(
  "workspace/WorkspaceBusyError",
  {}
) {}

interface TransactionShape {
  /** Holds this Workspace's write order until the transaction ends. */
  readonly withTransaction: (
    workspaceId: WorkspaceId
  ) => <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | WorkspaceBusyError, R>;
}

/**
 * Runs a unit of work atomically. Only the code that an RPC handler or workflow step calls opens a
 * transaction, and a nested call is a defect. A typed failure or a defect that escapes rolls back
 * all its writes. Lock timeouts fail with `WorkspaceBusyError`; other infrastructure failures are
 * defects.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}

interface AfterCommitShape {
  /**
   * Runs `effect` once, after the transaction it is called in commits, and never if it rolls back.
   * A crash between the commit and `effect` loses it. Its failure is logged and fails nothing.
   * Calling it outside a transaction is a defect.
   */
  readonly run: (effect: Effect.Effect<void>) => Effect.Effect<void>;
}

/**
 * Best-effort in-memory work, such as mail, that must wait for the current transaction to commit.
 * Separate from `Transaction`, so code that may not open a transaction can still schedule it.
 * Durable delivery needs a serializable job port instead of an `Effect`.
 */
export class AfterCommit extends Context.Service<
  AfterCommit,
  AfterCommitShape
>()("@recount/kernel/AfterCommit") {}
