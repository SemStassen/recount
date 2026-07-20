import { EntitySchema, WorkspaceId, WorkspaceMemberId } from "@recount/core";
import { Schema } from "effect";

export class WorkspaceMember extends EntitySchema.Class<WorkspaceMember>(
  "WorkspaceMember"
)({
  id: EntitySchema.UuidV7Create(WorkspaceMemberId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
    create: WorkspaceId,
  }),
  displayName: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
}) {}
