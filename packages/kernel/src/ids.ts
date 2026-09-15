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

export type TimeEntryId = typeof TimeEntryId.Type;

export const TimeEntryId = UUIDV7("TimeEntryId");

export type IntegrationId = typeof IntegrationId.Type;

export const IntegrationId = UUIDV7("IntegrationId");

export type IntegrationCredentialsId = typeof IntegrationCredentialsId.Type;

export const IntegrationCredentialsId = UUIDV7("IntegrationCredentialsId");

export type ProjectIntegrationId = typeof ProjectIntegrationId.Type;

export const ProjectIntegrationId = UUIDV7("ProjectIntegrationId");
