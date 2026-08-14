import { Authorization, Permissions } from "@recount/authorization";
import { Database } from "@recount/db";
import {
  CreateProject,
  ProjectCommands,
  UpdateProject,
} from "@recount/project";
import { WorkspaceContext } from "@recount/protocol";
import { Context, Effect, Layer, Schema } from "effect";

export class ProjectsOperations extends Context.Service<ProjectsOperations>()(
  "@recount/runtime-server/ProjectsOperations",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const database = yield* Database;
      const projectCommands = yield* ProjectCommands;

      return {
        createProject: (payload: typeof CreateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;

            const command = yield* Schema.decodeEffect(CreateProject.Command)(
              payload
            );
            yield* authorization.require({
              permission: Permissions.Project.Create,
              role: workspace.workspaceMember.role,
            });

            return yield* database.withTransaction(
              projectCommands.create({
                scope: { workspaceId: workspace.workspace.id },
                command,
              })
            );
          }),
        updateProject: (payload: typeof UpdateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;

            const command = yield* Schema.decodeEffect(UpdateProject.Command)(
              payload
            );
            yield* authorization.require({
              permission: Permissions.Project.Update,
              role: workspace.workspaceMember.role,
            });

            return yield* database.withTransaction(
              projectCommands.update({
                scope: { workspaceId: workspace.workspace.id },
                command,
              })
            );
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    ProjectsOperations,
    ProjectsOperations.make
  );
}
