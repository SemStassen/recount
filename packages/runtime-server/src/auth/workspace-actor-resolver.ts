import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import type { RepositoryError, WorkspaceActorShape } from "@recount/kernel";
import {
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "#shared/sql-errors.ts";

export class WorkspaceAccessDeniedError extends Schema.TaggedError<WorkspaceAccessDeniedError>()(
  "runtime-server/WorkspaceAccessDeniedError",
  { workspaceId: WorkspaceId }
) {}

interface WorkspaceActorResolverShape {
  readonly resolve: (params: {
    readonly userId: UserId;
    readonly workspaceId: WorkspaceId;
  }) => Effect.Effect<
    WorkspaceActorShape,
    WorkspaceAccessDeniedError | RepositoryError.Unexpected
  >;
}

export class WorkspaceActorResolver extends Context.Service<
  WorkspaceActorResolver,
  WorkspaceActorResolverShape
>()("@recount/runtime-server/WorkspaceActorResolver") {
  static readonly layer = Layer.effect(
    WorkspaceActorResolver,
    Effect.gen(function* () {
      const database = yield* Database;

      const findWorkspaceActor = SqlSchema.findOneOption({
        Request: Schema.Struct({
          userId: UserId,
          workspaceId: WorkspaceId,
        }),
        Result: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMemberId: WorkspaceMemberId,
          role: WorkspaceRole,
        }),
        execute: ({ userId, workspaceId }) =>
          database.drizzle
            .select({
              workspaceId: workspacesTable.id,
              workspaceMemberId: workspaceMembersTable.id,
              role: workspaceMembersTable.role,
            })
            .from(workspaceMembersTable)
            .innerJoin(
              workspacesTable,
              eq(workspacesTable.id, workspaceMembersTable.workspaceId)
            )
            .where(
              and(
                eq(workspaceMembersTable.userId, userId),
                eq(workspaceMembersTable.workspaceId, workspaceId)
              )
            )
            .limit(1)
            .execute(),
      });

      return WorkspaceActorResolver.of({
        resolve: Effect.fn("WorkspaceActorResolver.resolve")(function* ({
          userId,
          workspaceId,
        }) {
          const resolved = yield* findWorkspaceActor({
            userId,
            workspaceId,
          }).pipe(Effect.mapError(mapUnexpectedError));

          if (Option.isNone(resolved)) {
            return yield* Effect.fail(
              new WorkspaceAccessDeniedError({ workspaceId })
            );
          }

          return {
            workspaceId: resolved.value.workspaceId,
            workspaceMemberId: resolved.value.workspaceMemberId,
            role: resolved.value.role,
          };
        }),
      });
    })
  );
}
