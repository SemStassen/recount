import { Transaction } from "@recount/kernel";
import type {
  ClientId,
  RepositoryError,
  TransactionError,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientNotFoundError, ClientRepository } from "#client";

import type {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
} from "./commands.ts";
import {
  ClientNotAssignableError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import { Project, updateProject } from "./project.ts";

interface ProjectCommandHandlersShape {
  readonly create: (
    command: CreateProjectCommand
  ) => Effect.Effect<
    Project,
    | ClientNotFoundError
    | ClientNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly update: (
    command: UpdateProjectCommand
  ) => Effect.Effect<
    Project,
    | ClientNotFoundError
    | ClientNotAssignableError
    | ProjectNotFoundError
    | RepositoryError.Unexpected
    | TransactionError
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
      const clientRepo = yield* ClientRepository;
      const transaction = yield* Transaction;

      const checkClientAssignment = (clientId: ClientId) =>
        Effect.gen(function* () {
          const client = yield* Option.match(
            yield* clientRepo.findById(clientId),
            {
              onNone: () => Effect.fail(new ClientNotFoundError({ clientId })),
              onSome: Effect.succeed,
            }
          );

          if (client.archivedAt !== null) {
            return yield* new ClientNotAssignableError({ clientId: client.id });
          }

          return yield* Effect.void;
        });

      return ProjectCommandHandlers.of({
        create: Effect.fn("ProjectCommandHandlers.create")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              if (command.clientId !== null) {
                yield* checkClientAssignment(command.clientId);
              }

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

              // Existing links remain valid after a client is archived.
              if (
                updated.clientId !== null &&
                updated.clientId !== project.clientId
              ) {
                yield* checkClientAssignment(updated.clientId);
              }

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
