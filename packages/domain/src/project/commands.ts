import {
  AuthorizationError,
  generateUuid,
  ProjectId,
  TaggedCommand,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { ClientNotFoundError } from "#client";

import {
  ClientNotAssignableError,
  ProjectInUseError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import { Project, projectDefaults, ProjectPatch } from "./project.ts";

export const CreateProjectCommand = TaggedCommand(
  "project/CreateProject",
  {
    id: ProjectId.pipe(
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
    permission: "manageProjects",
    rejects: [
      AuthorizationError,
      ClientNotFoundError,
      ClientNotAssignableError,
    ],
  }
);

export type CreateProjectCommand = typeof CreateProjectCommand.Type;

export const UpdateProjectCommand = TaggedCommand(
  "project/UpdateProject",
  {
    id: ProjectId,
    patch: ProjectPatch,
  },
  {
    permission: "manageProjects",
    rejects: [
      AuthorizationError,
      ClientNotFoundError,
      ClientNotAssignableError,
      ProjectNotFoundError,
    ],
  }
);

export type UpdateProjectCommand = typeof UpdateProjectCommand.Type;

export const DeleteProjectCommand = TaggedCommand(
  "project/DeleteProject",
  {
    id: ProjectId,
  },
  {
    permission: "manageProjects",
    rejects: [AuthorizationError, ProjectInUseError, ProjectNotFoundError],
  }
);

export type DeleteProjectCommand = typeof DeleteProjectCommand.Type;

export const ArchiveProjectCommand = TaggedCommand(
  "project/ArchiveProject",
  {
    id: ProjectId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    permission: "manageProjects",
    rejects: [AuthorizationError, ProjectNotFoundError],
  }
);

export type ArchiveProjectCommand = typeof ArchiveProjectCommand.Type;

export const UnarchiveProjectCommand = TaggedCommand(
  "project/UnarchiveProject",
  { id: ProjectId },
  {
    permission: "manageProjects",
    rejects: [AuthorizationError, ProjectNotFoundError],
  }
);

export type UnarchiveProjectCommand = typeof UnarchiveProjectCommand.Type;
