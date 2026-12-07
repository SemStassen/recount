import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import type { WorkspaceActorShape } from "@recount/kernel";
import {
  UserId,
  WorkspaceAccessDeniedError,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceMemberResolverShape {
  readonly resolve: (params: {
    readonly userId: UserId;
    readonly workspaceId: WorkspaceId;
  }) => Effect.Effect<
    Pick<WorkspaceActorShape, "workspaceId" | "workspaceMemberId" | "role">,
    WorkspaceAccessDeniedError
  >;
}

export class WorkspaceMemberResolver extends Context.Service<
  WorkspaceMemberResolver,
  WorkspaceMemberResolverShape
>()("@recount/runtime-server/WorkspaceMemberResolver") {
  static readonly layer = Layer.effect(
    WorkspaceMemberResolver,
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
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.status, "active")
              )
            )
            .limit(1)
            .execute(),
      });

      return WorkspaceMemberResolver.of({
        resolve: Effect.fn("WorkspaceMemberResolver.resolve")(function* ({
          userId,
          workspaceId,
        }) {
          const maybeResolved = yield* findWorkspaceActor({
            userId,
            workspaceId,
          }).pipe(Effect.orDie);

          if (Option.isNone(maybeResolved)) {
            return yield* new WorkspaceAccessDeniedError({ workspaceId });
          }

          return maybeResolved.value;
        }),
      });
    })
  );
}
