import { Transaction } from "@recount/kernel";
import type { ClientId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { ClientNotFoundError } from "#client";
import { ClientLookupRepository } from "#client";

import type {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "./commands.ts";
import type {
  ProjectInUseError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import { ClientNotAssignableError } from "./project-errors.ts";
import { ProjectLookupRepository } from "./project-lookup-repository.ts";
import { ProjectRepository } from "./project-repository.ts";
import {
  archiveProject,
  canAssignClient,
  Project,
  unarchiveProject,
} from "./project.ts";

interface ProjectOperationsShape {
  readonly create: (
    command: CreateProjectCommand
  ) => Effect.Effect<Project, ClientNotFoundError | ClientNotAssignableError>;
  readonly update: (
    command: UpdateProjectCommand
  ) => Effect.Effect<
    Project,
    ClientNotFoundError | ClientNotAssignableError | ProjectNotFoundError
  >;
  readonly archive: (
    command: ArchiveProjectCommand
  ) => Effect.Effect<Project, ProjectNotFoundError>;
  readonly unarchive: (
    command: UnarchiveProjectCommand
  ) => Effect.Effect<Project, ProjectNotFoundError>;
  readonly delete: (
    command: DeleteProjectCommand
  ) => Effect.Effect<void, ProjectInUseError | ProjectNotFoundError>;
}

/** Authoritative Project writes, independent of how their inputs were requested. */
export class ProjectOperations extends Context.Service<
  ProjectOperations,
  ProjectOperationsShape
>()("@recount/project/ProjectOperations") {
  static readonly layer = Layer.effect(
    ProjectOperations,
    Effect.gen(function* () {
      const projectRepository = yield* ProjectRepository;
      const projectLookup = yield* ProjectLookupRepository;
      const clientLookup = yield* ClientLookupRepository;
      const transaction = yield* Transaction;

      const checkClientAssignment = Effect.fn(
        "ProjectOperations.checkClientAssignment"
      )(function* (clientId: ClientId) {
        const client = yield* clientLookup.getById(clientId);

        if (!canAssignClient(client)) {
          return yield* new ClientNotAssignableError({ clientId: client.id });
        }

        return yield* Effect.void;
      });

      return ProjectOperations.of({
        create: Effect.fn("ProjectOperations.create")(function* (command) {
          const project = Project.make(command);

          return yield* transaction.run(
            Effect.gen(function* () {
              if (project.clientId !== null) {
                yield* checkClientAssignment(project.clientId);
              }

              return yield* projectRepository.insert(project);
            })
          );
        }),
        update: Effect.fn("ProjectOperations.update")(function* ({
          id: projectId,
          patch,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const project = yield* projectLookup.getById(projectId);

              const updated = Project.make({ ...project, ...patch });

              // When a Client is archived, its existing links stay valid.
              if (
                updated.clientId !== null &&
                updated.clientId !== project.clientId
              ) {
                yield* checkClientAssignment(updated.clientId);
              }

              return yield* projectRepository.update(updated);
            })
          );
        }),
        archive: Effect.fn("ProjectOperations.archive")(function* ({
          id: projectId,
          archivedAt,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const project = yield* projectLookup.getById(projectId);

              const archived = archiveProject(project, archivedAt);

              return yield* projectRepository.update(archived);
            })
          );
        }),
        unarchive: Effect.fn("ProjectOperations.unarchive")(function* ({
          id: projectId,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const project = yield* projectLookup.getById(projectId);

              const unarchived = unarchiveProject(project);

              return yield* projectRepository.update(unarchived);
            })
          );
        }),
        delete: Effect.fn("ProjectOperations.delete")(function* ({
          id: projectId,
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const project = yield* projectLookup.getById(projectId);

              yield* projectRepository.delete(project);

              return yield* Effect.void;
            })
          );
        }),
      });
    })
  );
}
