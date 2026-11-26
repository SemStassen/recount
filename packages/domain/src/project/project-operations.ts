import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { ClientId, CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientLookupRepository } from "#client/operations";

import { ClientNotAssignableError } from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import {
  archiveProject,
  canAssignClient,
  Project,
  unarchiveProject,
} from "./project.ts";
import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "./sync-commands.ts";

interface ProjectOperationsShape {
  readonly create: CommandOperation<typeof CreateProjectCommand, Project>;
  readonly update: CommandOperation<typeof UpdateProjectCommand, Project>;
  readonly archive: CommandOperation<typeof ArchiveProjectCommand, Project>;
  readonly unarchive: CommandOperation<typeof UnarchiveProjectCommand, Project>;
  readonly delete: CommandOperation<typeof DeleteProjectCommand, void>;
}

export class ProjectOperations extends Context.Service<
  ProjectOperations,
  ProjectOperationsShape
>()("@recount/domain/project/ProjectOperations") {
  static readonly layer = Layer.effect(
    ProjectOperations,
    Effect.gen(function* () {
      const projectRepository = yield* ProjectRepository;
      const clientLookupRepository = yield* ClientLookupRepository;
      const workspaceActor = yield* WorkspaceActor;

      const checkClientAssignment = Effect.fnUntraced(function* (
        clientId: ClientId
      ) {
        const client = yield* clientLookupRepository.getById(clientId);

        if (!canAssignClient(client)) {
          return yield* new ClientNotAssignableError({ clientId: client.id });
        }

        return yield* Effect.void;
      });

      return ProjectOperations.of({
        create: makeCommandOperation(
          CreateProjectCommand,
          workspaceActor,
          Effect.fn("ProjectOperations.create")(function* ({
            projectId,
            ...fields
          }) {
            const project = Project.make({ ...fields, id: projectId });

            if (project.clientId !== null) {
              yield* checkClientAssignment(project.clientId);
            }

            return yield* projectRepository.insert(project);
          })
        ),
        update: makeCommandOperation(
          UpdateProjectCommand,
          workspaceActor,
          Effect.fn("ProjectOperations.update")(function* ({
            projectId,
            patch,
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
          })
        ),
        archive: makeCommandOperation(
          ArchiveProjectCommand,
          workspaceActor,
          Effect.fn("ProjectOperations.archive")(function* ({
            projectId,
            archivedAt,
          }) {
            const project = yield* projectRepository.getById(projectId);

            const archived = archiveProject(project, archivedAt);

            return yield* projectRepository.update(archived);
          })
        ),
        unarchive: makeCommandOperation(
          UnarchiveProjectCommand,
          workspaceActor,
          Effect.fn("ProjectOperations.unarchive")(function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            const unarchived = unarchiveProject(project);

            return yield* projectRepository.update(unarchived);
          })
        ),
        delete: makeCommandOperation(
          DeleteProjectCommand,
          workspaceActor,
          Effect.fn("ProjectOperations.delete")(function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            return yield* projectRepository.delete(project);
          })
        ),
      });
    })
  );
}

export const projectSyncCommandHandlers = (
  projectOperations: ProjectOperations["Service"]
) => ({
  "project/CreateProject": projectOperations.create,
  "project/UpdateProject": projectOperations.update,
  "project/ArchiveProject": projectOperations.archive,
  "project/UnarchiveProject": projectOperations.unarchive,
  "project/DeleteProject": projectOperations.delete,
});
