import { Database, workspaceMembersTable } from "@recount/db";
import {
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceActor,
  WorkspaceRole,
} from "@recount/kernel";
import type { CommandSchema, WorkspaceBusyError } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveMemberRoleRow = Schema.Struct({
  role: WorkspaceRole,
});

interface WorkspaceTransactionShape {
  /**
   * Opens a locked Workspace transaction, verifies the caller's membership and role still match
   * the resolved `WorkspaceActor`, and runs `work`.
   */
  readonly runVerified: <A, E, R>(
    work: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | WorkspaceAccessDeniedError | WorkspaceBusyError, R>;
  /**
   * Opens a locked Workspace transaction, verifies the caller's membership and role still match
   * the resolved `WorkspaceActor`, authorizes `command`, and runs `work`.
   */
  readonly run: <
    AccessRejects extends ReadonlyArray<Schema.Top>,
    Rejects extends ReadonlyArray<Schema.Top>,
    A,
    E,
    R,
  >(
    command: CommandSchema<AccessRejects, Rejects>,
    work: Effect.Effect<A, E, R>
  ) => Effect.Effect<
    A,
    | E
    | AccessRejects[number]["Type"]
    | WorkspaceAccessDeniedError
    | WorkspaceBusyError,
    R
  >;
}

/** The one way to open a Workspace transaction on both Sync and Action lanes. */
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
        Result: ActiveMemberRoleRow,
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

      const verifyActorMatches = Effect.gen(function* () {
        const maybeRow = yield* findActiveRole(undefined).pipe(Effect.orDie);

        if (
          Option.isNone(maybeRow) ||
          maybeRow.value.role !== workspaceActor.role
        ) {
          return yield* new WorkspaceAccessDeniedError({
            workspaceId: workspaceActor.workspaceId,
          });
        }

        return yield* Effect.void;
      });

      const withLock = transaction.withTransaction(workspaceActor.workspaceId);

      const runVerified = <A, E, R>(work: Effect.Effect<A, E, R>) =>
        withLock(verifyActorMatches.pipe(Effect.andThen(work)));

      return WorkspaceTransaction.of({
        runVerified,
        run: (command, work) =>
          runVerified(
            command.access.authorize(workspaceActor).pipe(Effect.andThen(work))
          ),
      });
    })
  );
}
