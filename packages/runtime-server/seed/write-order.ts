import { Transaction } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

/** Seeds write Workspace data the way production does, holding its write order. */
export const inWriteOrder = Effect.fnUntraced(function* <A, E, R>(
  workspaceId: WorkspaceId,
  write: Effect.Effect<A, E, R>
) {
  const transaction = yield* Transaction;

  return yield* transaction.withTransaction(workspaceId)(write);
});
