import { Database } from "@recount/db";
import { SessionRepository } from "@recount/identity";
import { generateUUID, SessionActor, WorkspaceMemberId } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import type { CreateWorkspaceCommand } from "@recount/workspace";
import {
  Workspace,
  WorkspaceNotFoundError,
  WorkspaceRepository,
} from "@recount/workspace";
import {
  WorkspaceMember,
  WorkspaceMemberRepository,
  WorkspaceMemberUsername,
} from "@recount/workspace-member";
import { Context, Effect, Layer, Option } from "effect";

import { WorkspaceQueries } from "#workspace/workspace-queries.ts";

export class WorkspaceOperations extends Context.Service<WorkspaceOperations>()(
  "@recount/runtime-server/WorkspaceOperations",
  {
    make: Effect.gen(function* () {
      const database = yield* Database;

      const workspaceRepo = yield* WorkspaceRepository;
      const workspaceMemberRepo = yield* WorkspaceMemberRepository;
      const sessionRepo = yield* SessionRepository;
      const workspaceQueries = yield* WorkspaceQueries;

      return {
        getWorkspaceById: Effect.fn("WorkspaceOperations.getWorkspaceById")(
          function* ({ workspaceId }: { readonly workspaceId: WorkspaceId }) {
            const session = yield* SessionActor;

            const workspace = yield* workspaceQueries
              .findByIdForUser({
                workspaceId,
                userId: session.userId,
              })
              .pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(new WorkspaceNotFoundError({ workspaceId })),
                    onSome: Effect.succeed,
                  })
                )
              );

            return workspace;
          }
        ),
        listWorkspaces: Effect.fn("WorkspaceOperations.listWorkspaces")(
          function* () {
            const session = yield* SessionActor;

            return yield* workspaceQueries.listForUser(session.userId);
          }
        ),
        createWorkspace: (command: CreateWorkspaceCommand) =>
          Effect.gen(function* () {
            const session = yield* SessionActor;

            return yield* database.withTransaction(
              Effect.gen(function* () {
                const workspace = yield* workspaceRepo.insert(
                  Workspace.make(command)
                );

                const { userFullName } = session;
                const username = WorkspaceMemberUsername.make(
                  userFullName.trim().split(/\s+/u)[0] ?? userFullName
                );

                yield* workspaceMemberRepo.insert({
                  workspaceId: workspace.id,
                  workspaceMember: WorkspaceMember.make({
                    id: WorkspaceMemberId.make(generateUUID()),
                    userId: session.userId,
                    role: "owner",
                    username,
                  }),
                });

                yield* sessionRepo.setLastActiveWorkspace({
                  id: session.sessionId,
                  userId: session.userId,
                  workspaceId: workspace.id,
                });

                return workspace;
              })
            );
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    WorkspaceOperations.make
  );
}
