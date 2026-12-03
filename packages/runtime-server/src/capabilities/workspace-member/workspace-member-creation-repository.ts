import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceId, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceMemberCreationRepositoryShape {
  readonly getById: (params: {
    workspaceId: WorkspaceId;
    workspaceMemberId: WorkspaceMemberId;
  }) => Effect.Effect<WorkspaceMember>;
  readonly insert: <Variant extends WorkspaceMember>(params: {
    workspaceId: WorkspaceId;
    workspaceMember: Variant;
  }) => Effect.Effect<Variant>;
  readonly update: <Variant extends WorkspaceMember>(params: {
    workspaceId: WorkspaceId;
    workspaceMember: Variant;
  }) => Effect.Effect<Variant>;
}

export class WorkspaceMemberCreationRepository extends Context.Service<
  WorkspaceMemberCreationRepository,
  WorkspaceMemberCreationRepositoryShape
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberCreationRepository"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const getWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMemberId: WorkspaceMemberId,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, workspaceMemberId }) =>
          database.drizzle
            .select()
            .from(workspaceMembersTable)
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, workspaceMemberId)
              )
            )
            .execute(),
      });

      const insertWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMember: WorkspaceMember,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, workspaceMember }) =>
          database.drizzle
            .insert(workspaceMembersTable)
            .values({
              ...workspaceMember,
              workspaceId,
            })
            .returning()
            .execute(),
      });

      const updateWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMember: WorkspaceMember,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, workspaceMember }) =>
          database.drizzle
            .update(workspaceMembersTable)
            .set(workspaceMember)
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, workspaceMember.id)
              )
            )
            .returning()
            .execute(),
      });

      return WorkspaceMemberCreationRepository.of({
        // An invitation references the Workspace Member with a foreign key, so a missing row is a defect.
        getById: Effect.fn("WorkspaceMemberCreationRepository.getById")(
          function* (params) {
            return yield* getWorkspaceMember(params).pipe(Effect.orDie);
          }
        ),
        // A write sets every column, so the stored Workspace Member is the one given, in its variant.
        insert: Effect.fn("WorkspaceMemberCreationRepository.insert")(
          function* <Variant extends WorkspaceMember>(params: {
            workspaceId: WorkspaceId;
            workspaceMember: Variant;
          }) {
            yield* insertWorkspaceMember(params).pipe(Effect.orDie);

            return params.workspaceMember;
          }
        ),
        update: Effect.fn("WorkspaceMemberCreationRepository.update")(
          function* <Variant extends WorkspaceMember>(params: {
            workspaceId: WorkspaceId;
            workspaceMember: Variant;
          }) {
            yield* updateWorkspaceMember(params).pipe(Effect.orDie);

            return params.workspaceMember;
          }
        ),
      });
    })
  );
}
