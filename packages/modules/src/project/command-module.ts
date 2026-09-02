import type { RepositoryError } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
} from "./commands.ts";
import { ProjectNotFoundError } from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import { Project, updateProject } from "./project.ts";

interface ProjectCommandsShape {
  readonly create: (
    command: CreateProjectCommand
  ) => Effect.Effect<Project, RepositoryError.Unexpected>;
  readonly update: (
    command: UpdateProjectCommand
  ) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    command: DeleteProjectCommand
  ) => Effect.Effect<void, ProjectNotFoundError | RepositoryError.Unexpected>;
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly layer = Layer.effect(
    ProjectCommands,
    Effect.gen(function* () {
      const projectRepo = yield* ProjectRepository;

      return ProjectCommands.of({
        create: Effect.fn("ProjectCommands.create")(function* (command) {
          return yield* projectRepo.insert(Project.make(command));
        }),
        update: Effect.fn("ProjectCommands.update")(function* (command) {
          const project = yield* projectRepo.findById(command.id).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.fail(
                    new ProjectNotFoundError({ projectId: command.id })
                  ),
                onSome: Effect.succeed,
              })
            )
          );

          const updated = updateProject(project, command.patch);

          return yield* projectRepo.update(updated);
        }),
        delete: Effect.fn("ProjectCommands.delete")(function* (command) {
          const project = yield* projectRepo.findById(command.id).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.fail(
                    new ProjectNotFoundError({ projectId: command.id })
                  ),
                onSome: Effect.succeed,
              })
            )
          );

          yield* projectRepo.delete(project);

          return yield* Effect.void;
        }),
      });
    })
  );
}
