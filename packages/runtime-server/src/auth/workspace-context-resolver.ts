import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import type { RepositoryError } from "@recount/kernel";
import {
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "../sql-errors";
import type { WorkspaceContextShape } from "./workspace-context";

export class WorkspaceAccessDeniedError extends Schema.TaggedErrorClass<WorkspaceAccessDeniedError>()(
  "runtime-server/WorkspaceAccessDeniedError",
  { workspaceId: WorkspaceId }
) {}

interface WorkspaceContextResolverShape {
  readonly resolve: (params: {
    readonly userId: UserId;
    readonly workspaceId: WorkspaceId;
  }) => Effect.Effect<
    WorkspaceContextShape,
    WorkspaceAccessDeniedError | RepositoryError.Unexpected
  >;
}

export class WorkspaceContextResolver extends Context.Service<
  WorkspaceContextResolver,
  WorkspaceContextResolverShape
>()("@recount/runtime-server/WorkspaceContextResolver") {
  static readonly layer = Layer.effect(
    WorkspaceContextResolver,
    Effect.gen(function* () {
      const database = yield* Database;

      const findWorkspaceContext = SqlSchema.findOneOption({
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

      return WorkspaceContextResolver.of({
        resolve: Effect.fn("WorkspaceContextResolver.resolve")(function* ({
          userId,
          workspaceId,
        }) {
          const resolved = yield* findWorkspaceContext({
            userId,
            workspaceId,
          }).pipe(Effect.mapError(mapUnexpectedError));

          if (Option.isNone(resolved)) {
            return yield* Effect.fail(
              new WorkspaceAccessDeniedError({ workspaceId })
            );
          }

          return {
            workspace: {
              id: resolved.value.workspaceId,
            },
            workspaceMember: {
              id: resolved.value.workspaceMemberId,
              role: resolved.value.role,
            },
          };
        }),
      });
    })
  );
}
