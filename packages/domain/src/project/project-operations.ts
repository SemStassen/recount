import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { ClientId, WorkspaceSyncOperations } from "@recount/kernel";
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

export class ProjectOperations extends Context.Service<
  ProjectOperations,
  WorkspaceSyncOperations<typeof syncCommands>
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
        "project/CreateProject": makeWorkspaceSyncOperation(
          syncCommands.CreateProjectCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId, ...fields }) {
            const project = Project.make({ ...fields, id: projectId });

            if (project.clientId !== null) {
              yield* checkClientAssignment(project.clientId);
            }

            return yield* projectRepository.insert(project);
          })
        ),
        "project/UpdateProject": makeWorkspaceSyncOperation(
          syncCommands.UpdateProjectCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId, patch }) {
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
        "project/ArchiveProject": makeWorkspaceSyncOperation(
          syncCommands.ArchiveProjectCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId, archivedAt }) {
            const project = yield* projectRepository.getById(projectId);

            const archived = archiveProject(project, archivedAt);

            return yield* projectRepository.update(archived);
          })
        ),
        "project/UnarchiveProject": makeWorkspaceSyncOperation(
          syncCommands.UnarchiveProjectCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            const unarchived = unarchiveProject(project);

            return yield* projectRepository.update(unarchived);
          })
        ),
        "project/DeleteProject": makeWorkspaceSyncOperation(
          syncCommands.DeleteProjectCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId }) {
            const project = yield* projectRepository.getById(projectId);

            return yield* projectRepository.delete(project);
          })
        ),
      });
    })
  );
}
