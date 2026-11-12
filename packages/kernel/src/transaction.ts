import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceId } from "./ids.ts";

interface TransactionShape {
  /**
   * No other transaction changes this Workspace's data until this one ends. Thus a read and the
   * write that follows it lose no concurrent change, and the Workspace's transactions commit one
   * at a time.
   */
  readonly withTransaction: (
    workspaceId: WorkspaceId
  ) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
}

/**
 * Runs a unit of work atomically. Only the code that something outside calls (an RPC handler, a
 * workflow step) opens one, so the caller decides the unit. The code it calls opens none, and a
 * nested call is a defect. A typed failure or a defect that escapes rolls back all its writes.
 * Infrastructure failures are defects. The typed channel carries only the work's failures.
 */
export class Transaction extends Context.Service<
  Transaction,
  TransactionShape
>()("@recount/kernel/Transaction") {}
