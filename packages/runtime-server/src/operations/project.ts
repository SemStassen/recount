import { Authorization, Permissions } from "@recount/authorization";
import { Database } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type {
  CreateProjectCommand,
  UpdateProjectCommand,
} from "@recount/project";
import { ProjectCommands } from "@recount/project";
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
            const workspaceActor = yield* WorkspaceActor;

            yield* authorization.require({
              permission: Permissions.Project.Create,
              role: workspaceActor.role,
            });

            return yield* database.withTransaction(
              projectCommands.create(command)
            );
          }),
        updateProject: (command: UpdateProjectCommand) =>
          Effect.gen(function* () {
            const workspaceActor = yield* WorkspaceActor;

            yield* authorization.require({
              permission: Permissions.Project.Update,
              role: workspaceActor.role,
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
