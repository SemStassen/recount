import { Authorization, Permissions } from "@recount/authorization";
import { Database } from "@recount/db";
import type {
  CreateProjectCommand,
  UpdateProjectCommand,
} from "@recount/project";
import { ProjectCommands } from "@recount/project";
import { WorkspaceContext } from "@recount/protocol";
import { Context, Effect, Layer } from "effect";

export class ProjectOperations extends Context.Service<ProjectOperations>()(
  "@recount/runtime-server/ProjectOperations",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const database = yield* Database;
      const projectCommands = yield* ProjectCommands;

      return {
        createProject: (command: CreateProjectCommand) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;

            yield* authorization.require({
              permission: Permissions.Project.Create,
              role: workspace.workspaceMember.role,
            });

            return yield* database.withTransaction(
              projectCommands.create(command)
            );
          }),
        updateProject: (command: UpdateProjectCommand) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;

            yield* authorization.require({
              permission: Permissions.Project.Update,
              role: workspace.workspaceMember.role,
            });

            return yield* database.withTransaction(
              projectCommands.update(command)
            );
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    ProjectOperations,
    ProjectOperations.make
  );
}
