import { Database } from "@recount/db";
import { IdentityCommands } from "@recount/identity";
import type { WorkspaceId } from "@recount/kernel";
import { SessionContext } from "@recount/protocol";
import {
  CreateWorkspace,
  WorkspaceCommands,
  WorkspaceQueries,
  WorkspaceNotFoundError,
  WorkspaceRepository,
} from "@recount/workspace";
import { WorkspaceMemberCommands } from "@recount/workspace-member";
import { Context, Effect, Layer, Option, Schema } from "effect";

export class WorkspaceOperations extends Context.Service<WorkspaceOperations>()(
  "@recount/runtime-server/WorkspaceOperations",
  {
    make: Effect.gen(function* () {
      const database = yield* Database;

      const workspaceCommands = yield* WorkspaceCommands;
      const workspaceQueries = yield* WorkspaceQueries;
      const workspaceRepo = yield* WorkspaceRepository;
      const workspaceMemberCommands = yield* WorkspaceMemberCommands;
      const identityCommands = yield* IdentityCommands;

      return {
        getWorkspaceById: Effect.fn("WorkspaceOperations.getWorkspaceById")(
          function* ({ workspaceId }: { readonly workspaceId: WorkspaceId }) {
            const session = yield* SessionContext;

            const workspace = yield* workspaceQueries
              .findByIdForUser({
                workspaceId,
                userId: session.user.id,
              })
              .pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(
                        new WorkspaceNotFoundError({
                          workspaceId,
                        })
                      ),
                    onSome: Effect.succeed,
                  })
                )
              );

            return workspace;
          }
        ),
        listWorkspaces: Effect.fn("WorkspaceOperations.listWorkspaces")(
          function* () {
            const session = yield* SessionContext;

            return yield* workspaceRepo.listForUser(session.user.id);
          }
        ),
        createWorkspace: (payload: typeof CreateWorkspace.Command.Encoded) =>
          Effect.gen(function* () {
            const session = yield* SessionContext;

            const command = yield* Schema.decodeEffect(CreateWorkspace.Command)(
              payload
            );

            return yield* database.withTransaction(
              Effect.gen(function* () {
                const workspace = yield* workspaceCommands.create(command);

                yield* workspaceMemberCommands.create({
                  scope: {
                    workspaceId: workspace.id,
                  },
                  command: {
                    userId: session.user.id,
                    workspaceRole: "owner",
                    displayName: session.user.fullName,
                  },
                });

                yield* identityCommands.setLastActiveWorkspace({
                  sessionId: session.session.id,
                  userId: session.user.id,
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
