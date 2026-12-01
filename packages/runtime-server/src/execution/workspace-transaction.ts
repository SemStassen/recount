import { Database, workspaceMembersTable } from "@recount/db";
import {
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceActor,
  WorkspaceBusyError,
  WorkspaceRole,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export type WorkspaceTransactionError =
  | WorkspaceAccessDeniedError
  | WorkspaceBusyError;

const ActiveWorkspaceMemberRoleRow = Schema.Struct({
  role: WorkspaceRole,
});

interface WorkspaceTransactionShape {
  readonly withTransaction: <A, E, R>(
    work: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | WorkspaceTransactionError, R>;
}

export class WorkspaceTransaction extends Context.Service<
  WorkspaceTransaction,
  WorkspaceTransactionShape
>()("@recount/runtime-server/WorkspaceTransaction") {
  static readonly layer = Layer.effect(
    WorkspaceTransaction,
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      const findActiveRole = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: ActiveWorkspaceMemberRoleRow,
        execute: () =>
          database.drizzle
            .select({ role: workspaceMembersTable.role })
            .from(workspaceMembersTable)
            .where(
              and(
                eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId),
                eq(
                  workspaceMembersTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceMembersTable.status, "active")
              )
            )
            .limit(1)
            .execute(),
      });

      const withLock = transaction.withTransaction(workspaceActor.workspaceId);

      return WorkspaceTransaction.of({
        withTransaction: Effect.fn("WorkspaceTransaction.withTransaction")(
          function* <A, E, R>(
            work: Effect.Effect<A, E, R>
          ): Effect.fn.Return<A, E | WorkspaceTransactionError, R> {
            const maybeRow = yield* findActiveRole(undefined).pipe(
              Effect.orDie
            );

            if (Option.isNone(maybeRow)) {
              return yield* new WorkspaceAccessDeniedError({
                workspaceId: workspaceActor.workspaceId,
              });
            }

            if (maybeRow.value.role !== workspaceActor.role) {
              return yield* new WorkspaceBusyError();
            }

            return yield* work;
          },
          withLock
        ),
      });
    })
  );
}
