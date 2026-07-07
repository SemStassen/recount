import { EntitySchema, WorkspaceId, ProjectId } from "@recount/core";
import { Schema } from "effect";

export class Project extends EntitySchema.Class<Project>("Project")({
  id: EntitySchema.UuidV7Create(ProjectId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
  }),
  name: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
  isBillable: EntitySchema.Field({
    entity: Schema.Boolean,
    create: Schema.optionalKey(Schema.Boolean),
    patch: Schema.optionalKey(Schema.Boolean),
  }),
}) {}
