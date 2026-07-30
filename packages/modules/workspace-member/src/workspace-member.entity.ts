import {
  EntitySchema,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

export class WorkspaceMember extends EntitySchema.Class<WorkspaceMember>(
  "WorkspaceMember"
)({
  id: EntitySchema.UuidV7Create(WorkspaceMemberId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
    create: WorkspaceId,
  }),
  userId: EntitySchema.Field({
    entity: UserId,
    create: UserId,
  }),
  role: EntitySchema.Field({
    entity: WorkspaceRole,
    create: WorkspaceRole,
    patch: Schema.optionalKey(WorkspaceRole),
  }),
  displayName: EntitySchema.Field({
    entity: Schema.NonEmptyString,
    create: Schema.String,
    patch: Schema.optionalKey(Schema.String),
  }),
}) {}
