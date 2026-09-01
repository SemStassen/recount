import { Database } from "@recount/db";
import type {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
} from "@recount/modules/project";
import { ProjectCommands } from "@recount/modules/project";
import { Context, Effect, Layer } from "effect";

export class ProjectOperations extends Context.Service<ProjectOperations>()(
  "@recount/runtime-server/ProjectOperations",
  {
    make: Effect.gen(function* () {
      const database = yield* Database;
      const projectCommands = yield* ProjectCommands;

      return {
        createProject: (command: CreateProjectCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              projectCommands.create(command)
            );
          }),
        updateProject: (command: UpdateProjectCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              projectCommands.update(command)
            );
          }),
        deleteProject: (command: DeleteProjectCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              projectCommands.delete(command)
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
