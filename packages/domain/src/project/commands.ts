import { generateUuid, ProjectId } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { Project, projectDefaults, ProjectPatch } from "./project.ts";

export const CreateProjectCommand = Schema.Struct({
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
  hourlyRate: Project.fields.hourlyRate.pipe(
    Schema.withConstructorDefault(Effect.succeed(projectDefaults.hourlyRate))
  ),
  color: Project.fields.color.pipe(
    Schema.withConstructorDefault(Effect.succeed(projectDefaults.color))
  ),
  summary: Project.fields.summary.pipe(
    Schema.withConstructorDefault(Effect.succeed(projectDefaults.summary))
  ),
});

export type CreateProjectCommand = typeof CreateProjectCommand.Type;

export const UpdateProjectCommand = Schema.Struct({
  id: ProjectId,
  patch: ProjectPatch,
});

export type UpdateProjectCommand = typeof UpdateProjectCommand.Type;

export const DeleteProjectCommand = Schema.Struct({
  id: ProjectId,
});

export type DeleteProjectCommand = typeof DeleteProjectCommand.Type;

export const ArchiveProjectCommand = Schema.Struct({
  id: ProjectId,
  archivedAt: Schema.DateTimeUtc.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export type ArchiveProjectCommand = typeof ArchiveProjectCommand.Type;

export const UnarchiveProjectCommand = Schema.Struct({ id: ProjectId });

export type UnarchiveProjectCommand = typeof UnarchiveProjectCommand.Type;
