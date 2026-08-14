import { Database } from "@recount/db";
import { IdentityCommands } from "@recount/identity";
import { SessionContext } from "@recount/protocol";
import { CreateWorkspace, WorkspaceCommands } from "@recount/workspace";
import { WorkspaceMemberCommands } from "@recount/workspace-member";
import { Context, Effect, Layer, Schema } from "effect";

export class WorkspaceOperations extends Context.Service<WorkspaceOperations>()(
  "@recount/runtime-server/WorkspaceOperations",
  {
    make: Effect.gen(function* () {
      // const authorization = yield* Authorization;
      const database = yield* Database;

      const workspaceCommands = yield* WorkspaceCommands;
      const workspaceMemberCommands = yield* WorkspaceMemberCommands;
      const identityCommands = yield* IdentityCommands;

      return {
        createWorkspace: (payload: typeof CreateWorkspace.Command.Encoded) =>
          Effect.gen(function* () {
            const session = yield* SessionContext;

            const command = yield* Schema.decodeEffect(CreateWorkspace.Command)(
              payload
            );

            // yield* authorization.require({
            //   permission: Permissions.Project.Create,
            //   role: workspace.workspaceMember.role,
            // });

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
                    displayName: "PLACEHOLDER",
                  },
                });

                yield* identityCommands.setLastActiveWorkspace({
                  sessionId: session.session.id,
                  userId: session.user.id,
                  workspaceId: workspace.id,
                });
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
