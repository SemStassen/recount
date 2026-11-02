import { Transaction } from "@recount/kernel";
import type { ClientId, CommandRejection } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientLookupRepository } from "#client";

import type {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "./commands.ts";
import { ClientNotAssignableError } from "./project-errors.ts";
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
  ) => Effect.Effect<Project, CommandRejection<typeof CreateProjectCommand>>;
  readonly update: (
    command: UpdateProjectCommand
  ) => Effect.Effect<Project, CommandRejection<typeof UpdateProjectCommand>>;
  readonly archive: (
    command: ArchiveProjectCommand
  ) => Effect.Effect<Project, CommandRejection<typeof ArchiveProjectCommand>>;
  readonly unarchive: (
    command: UnarchiveProjectCommand
  ) => Effect.Effect<Project, CommandRejection<typeof UnarchiveProjectCommand>>;
  readonly delete: (
    command: DeleteProjectCommand
  ) => Effect.Effect<void, CommandRejection<typeof DeleteProjectCommand>>;
}

/** Authoritative Project writes, independent of how their inputs were requested. */
export class ProjectOperations extends Context.Service<
  ProjectOperations,
  ProjectOperationsShape
>()("@recount/domain/project/ProjectOperations") {
  static readonly layer = Layer.effect(
    ProjectOperations,
    Effect.gen(function* () {
      const projectRepository = yield* ProjectRepository;
      const clientLookupRepository = yield* ClientLookupRepository;
      const transaction = yield* Transaction;

      const checkClientAssignment = Effect.fn(
        "ProjectOperations.checkClientAssignment"
      )(function* (clientId: ClientId) {
        const client = yield* clientLookupRepository.getById(clientId);

        if (!canAssignClient(client)) {
          return yield* ClientNotAssignableError.make({ clientId: client.id });
        }

        return yield* Effect.void;
      });

      return ProjectOperations.of({
        create: Effect.fn("ProjectOperations.create")(function* ({ input }) {
          const project = Project.make(input);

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
          input: { id: projectId, patch },
        }) {
          const project = yield* projectRepository.getById(projectId);

          const updated = Project.make({ ...project, ...patch });

          // When a Client is archived, its existing links stay valid.
          if (
            updated.clientId !== null &&
            updated.clientId !== project.clientId
          ) {
            yield* checkClientAssignment(updated.clientId);
          }

          return yield* projectRepository.update(updated);
        }, transaction.run),
        archive: Effect.fn("ProjectOperations.archive")(function* ({
          input: { id: projectId, archivedAt },
        }) {
          const project = yield* projectRepository.getById(projectId);

          const archived = archiveProject(project, archivedAt);

          return yield* projectRepository.update(archived);
        }, transaction.run),
        unarchive: Effect.fn("ProjectOperations.unarchive")(function* ({
          input: { id: projectId },
        }) {
          const project = yield* projectRepository.getById(projectId);

          const unarchived = unarchiveProject(project);

          return yield* projectRepository.update(unarchived);
        }, transaction.run),
        delete: Effect.fn("ProjectOperations.delete")(function* ({
          input: { id: projectId },
        }) {
          const project = yield* projectRepository.getById(projectId);

          yield* projectRepository.delete(project);

          return yield* Effect.void;
        }, transaction.run),
      });
    })
  );
}
