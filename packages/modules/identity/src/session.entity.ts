import { EntitySchema, UserId, SessionId, WorkspaceId } from "@recount/kernel";

export class Session extends EntitySchema.Class<Session>("Session")({
  id: EntitySchema.UuidV7Create(SessionId),
  userId: EntitySchema.UuidV7Create(UserId),
  lastActiveWorkspaceId: EntitySchema.UuidV7Create(WorkspaceId),
}) {}
