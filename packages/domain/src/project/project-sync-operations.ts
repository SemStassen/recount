import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { ClientId, WorkspaceSyncOperationsOf } from "@recount/kernel";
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
import * as syncCommands from "./sync-commands.ts";

export class ProjectSyncOperations extends Context.Service<
  ProjectSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/project/ProjectSyncOperations") {
  static readonly layer = Layer.effect(
    ProjectSyncOperations,
    Effect.gen(function* () {
      const projectRepository = yield* ProjectRepository;
      const clientLookupRepository = yield* ClientLookupRepository;

      const checkClientAssignment = Effect.fnUntraced(function* (
        clientId: ClientId
      ) {
        const client = yield* clientLookupRepository.getById(clientId);

        if (!canAssignClient(client)) {
          return yield* new ClientNotAssignableError({ clientId: client.id });
        }

        return yield* Effect.void;
      });

      return ProjectSyncOperations.of({
        "project/CreateProject": yield* makeWorkspaceSyncOperation(
          syncCommands.CreateProjectCommand,
          function* ({ projectId, ...fields }) {
            const project = Project.make({ ...fields, id: projectId });

            if (project.clientId !== null) {
              yield* checkClientAssignment(project.clientId);
            }

            return yield* projectRepository.insert(project);
          }
        ),
        "project/UpdateProject": yield* makeWorkspaceSyncOperation(
          syncCommands.UpdateProjectCommand,
          function* ({ projectId, patch }) {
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
          }
        ),
        "project/ArchiveProject": yield* makeWorkspaceSyncOperation(
          syncCommands.ArchiveProjectCommand,
          function* ({ projectId, archivedAt }) {
            const project = yield* projectRepository.getById(projectId);

            const archived = archiveProject(project, archivedAt);

            return yield* projectRepository.update(archived);
          }
        ),
        "project/UnarchiveProject": yield* makeWorkspaceSyncOperation(
          syncCommands.UnarchiveProjectCommand,
          function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            const unarchived = unarchiveProject(project);

            return yield* projectRepository.update(unarchived);
          }
        ),
        "project/DeleteProject": yield* makeWorkspaceSyncOperation(
          syncCommands.DeleteProjectCommand,
          function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            return yield* projectRepository.delete(project);
          }
        ),
      });
    })
  );
}
