import {
  generateUuid,
  workspaceMembersWith,
  ProjectId,
  WorkspaceCommand,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { ClientNotFoundError } from "#client";

import {
  ClientNotAssignableError,
  ProjectInUseError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import { Project, projectDefaults, ProjectPatch } from "./project.ts";

export const CreateProjectCommand = WorkspaceCommand(
  "project/CreateProject",
  {
    projectId: ProjectId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => ProjectId.make(generateUuid()))
      )
    ),
    clientId: Project.fields.clientId.pipe(
      Schema.withConstructorDefault(Effect.succeed(projectDefaults.clientId))
    ),
    name: Project.fields.name,
    isBillable: Project.fields.isBillable.pipe(
      Schema.withConstructorDefault(Effect.succeed(projectDefaults.isBillable))
    ),
    color: Project.fields.color.pipe(
      Schema.withConstructorDefault(Effect.succeed(projectDefaults.color))
    ),
    summary: Project.fields.summary.pipe(
      Schema.withConstructorDefault(Effect.succeed(projectDefaults.summary))
    ),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("projects:write"),
    rejects: [ClientNotFoundError, ClientNotAssignableError],
    success: Project,
  }
);

export type CreateProjectCommand = typeof CreateProjectCommand.Type;

export const UpdateProjectCommand = WorkspaceCommand(
  "project/UpdateProject",
  {
    projectId: ProjectId,
    patch: ProjectPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("projects:write"),
    rejects: [
      ClientNotFoundError,
      ClientNotAssignableError,
      ProjectNotFoundError,
    ],
    success: Project,
  }
);

export type UpdateProjectCommand = typeof UpdateProjectCommand.Type;

export const DeleteProjectCommand = WorkspaceCommand(
  "project/DeleteProject",
  {
    projectId: ProjectId,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("projects:write"),
    rejects: [ProjectInUseError, ProjectNotFoundError],
    success: Schema.Void,
  }
);

export type DeleteProjectCommand = typeof DeleteProjectCommand.Type;

export const ArchiveProjectCommand = WorkspaceCommand(
  "project/ArchiveProject",
  {
    projectId: ProjectId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("projects:write"),
    rejects: [ProjectNotFoundError],
    success: Project,
  }
);

export type ArchiveProjectCommand = typeof ArchiveProjectCommand.Type;

export const UnarchiveProjectCommand = WorkspaceCommand(
  "project/UnarchiveProject",
  { projectId: ProjectId },
  {
    lane: "sync",
    access: workspaceMembersWith("projects:write"),
    rejects: [ProjectNotFoundError],
    success: Project,
  }
);

export type UnarchiveProjectCommand = typeof UnarchiveProjectCommand.Type;
