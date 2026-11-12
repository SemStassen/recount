import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceId } from "./ids.ts";

interface TransactionShape {
  readonly run: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>;
  /**
   * `run`, and no other transaction changes this Workspace's data until this one ends. Thus a
   * read and the write that follows it lose no concurrent change, and the Workspace's
   * transactions commit in the order they start.
   */
  readonly runInWorkspace: (
    workspaceId: WorkspaceId
  ) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
}

/**
 * Runs a workflow atomically, also when another module calls the workflow.
 * A nested call joins the outer transaction. It does not commit on its own.
 * A typed failure or a defect that escapes the outer call rolls back all its writes.
 * Infrastructure failures are defects. The typed channel carries only workflow failures.
 *
 * Each implementation defines its own atomicity and rollback guarantees.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
