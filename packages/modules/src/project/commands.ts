import { generateUUID, HexColor, ProjectId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { Project, ProjectPatch } from "./project.ts";

export const CreateProjectCommand = Schema.Struct({
  id: ProjectId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ProjectId.make(generateUUID()))
    )
  ),
  clientId: Project.fields.clientId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable.pipe(
    Schema.withConstructorDefault(Effect.succeed(false))
  ),
  color: Project.fields.color.pipe(
    Schema.withConstructorDefault(Effect.succeed(HexColor.make("#ffffff")))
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
