import { EntitySchema, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export class Workspace extends EntitySchema.Class<Workspace>("Workspace")({
  id: EntitySchema.UuidV7Create(WorkspaceId),
  name: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
  slug: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
}) {}
