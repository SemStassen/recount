import { Transaction } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
} from "./commands.ts";
import { ProjectNotFoundError } from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import { Project, updateProject } from "./project.ts";

interface ProjectCommandHandlersShape {
  readonly create: (
    command: CreateProjectCommand
  ) => Effect.Effect<Project, RepositoryError.Unexpected | TransactionError>;
  readonly update: (
    command: UpdateProjectCommand
  ) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
  readonly delete: (
    command: DeleteProjectCommand
  ) => Effect.Effect<
    void,
    ProjectNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class ProjectCommandHandlers extends Context.Service<
  ProjectCommandHandlers,
  ProjectCommandHandlersShape
>()("@recount/project/ProjectCommandHandlers") {
  static readonly layer = Layer.effect(
    ProjectCommandHandlers,
    Effect.gen(function* () {
      const projectRepo = yield* ProjectRepository;
      const transaction = yield* Transaction;

      return ProjectCommandHandlers.of({
        create: Effect.fn("ProjectCommandHandlers.create")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              return yield* projectRepo.insert(Project.make(command));
            })
          );
        }),
        update: Effect.fn("ProjectCommandHandlers.update")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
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
            })
          );
        }),
        delete: Effect.fn("ProjectCommandHandlers.delete")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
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
            })
          );
        }),
      });
    })
  );
}
