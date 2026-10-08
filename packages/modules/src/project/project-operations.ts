import { Transaction } from "@recount/kernel";
import type {
  ClientId,
  ProjectId,
  RepositoryError,
  TransactionError,
} from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { ClientNotFoundError, ClientRepository } from "#client";

import {
  ClientNotAssignableError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import { updateProject } from "./project.ts";
import type { Project, ProjectPatch } from "./project.ts";

interface ProjectOperationsShape {
  readonly create: (
    project: Project
  ) => Effect.Effect<
    Project,
    | ClientNotFoundError
    | ClientNotAssignableError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly update: (
    projectId: ProjectId,
    patch: ProjectPatch
  ) => Effect.Effect<
    Project,
    | ClientNotFoundError
    | ClientNotAssignableError
    | ProjectNotFoundError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly delete: (
    projectId: ProjectId
  ) => Effect.Effect<
    void,
    ProjectNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

/** Authoritative Project writes, independent of how their inputs were requested. */
export class ProjectOperations extends Context.Service<
  ProjectOperations,
  ProjectOperationsShape
>()("@recount/project/ProjectOperations") {
  static readonly layer = Layer.effect(
    ProjectOperations,
    Effect.gen(function* () {
      const projectRepo = yield* ProjectRepository;
      const clientRepo = yield* ClientRepository;
      const transaction = yield* Transaction;

      const checkClientAssignment = Effect.fn(
        "ProjectOperations.checkClientAssignment"
      )(function* (clientId: ClientId) {
        const client = yield* clientRepo.findById(clientId).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(new ClientNotFoundError({ clientId })),
              onSome: Effect.succeed,
            })
          )
        );

        if (client.archivedAt !== null) {
          return yield* new ClientNotAssignableError({ clientId: client.id });
        }

        return yield* Effect.void;
      });

      return ProjectOperations.of({
        create: Effect.fn("ProjectOperations.create")(function* (project) {
          return yield* transaction.run(
            Effect.gen(function* () {
              if (project.clientId !== null) {
                yield* checkClientAssignment(project.clientId);
              }

              return yield* projectRepo.insert(project);
            })
          );
        }),
        update: Effect.fn("ProjectOperations.update")(
          function* (projectId, patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const project = yield* projectRepo.findById(projectId).pipe(
                  Effect.flatMap(
                    Option.match({
                      onNone: () =>
                        Effect.fail(new ProjectNotFoundError({ projectId })),
                      onSome: Effect.succeed,
                    })
                  )
                );

                const updated = updateProject(project, patch);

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
          }
        ),
        delete: Effect.fn("ProjectOperations.delete")(function* (projectId) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const project = yield* projectRepo.findById(projectId).pipe(
                Effect.flatMap(
                  Option.match({
                    onNone: () =>
                      Effect.fail(new ProjectNotFoundError({ projectId })),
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
