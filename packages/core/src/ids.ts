import { Schema } from "effect";

const UUIDV7 = <B extends string>(identifier: B) =>
  Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand(identifier));

export type UserId = typeof UserId.Type;
export const UserId = UUIDV7("UserId");

export type SessionId = typeof SessionId.Type;
export const SessionId = UUIDV7("SessionId");

export type WorkspaceId = typeof WorkspaceId.Type;
export const WorkspaceId = UUIDV7("WorkspaceId");

export type WorkspaceMemberId = typeof WorkspaceMemberId.Type;
export const WorkspaceMemberId = UUIDV7("WorkspaceMemberId");

export type WorkspaceInvitationId = typeof WorkspaceInvitationId.Type;
export const WorkspaceInvitationId = UUIDV7("WorkspaceInvitationId");

export type ProjectId = typeof ProjectId.Type;
export const ProjectId = UUIDV7("ProjectId");

export type CommandId = typeof CommandId.Type;
export const CommandId = UUIDV7("CommandId");

export type TrackedTimeId = typeof TrackedTimeId.Type;
export const TrackedTimeId = UUIDV7("TrackedTimeId");
