import { Schema } from "effect";

const UUIDV7 = <B extends string>(identifier: B) =>
  Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand(identifier));

export const UserId = UUIDV7("UserId");

export type UserId = typeof UserId.Type;

export const SessionId = UUIDV7("SessionId");

export type SessionId = typeof SessionId.Type;

export const WorkspaceId = UUIDV7("WorkspaceId");

export type WorkspaceId = typeof WorkspaceId.Type;

export const WorkspaceMemberId = UUIDV7("WorkspaceMemberId");

export type WorkspaceMemberId = typeof WorkspaceMemberId.Type;

export const WorkspaceInvitationId = UUIDV7("WorkspaceInvitationId");

export type WorkspaceInvitationId = typeof WorkspaceInvitationId.Type;

export const ActivityId = UUIDV7("ActivityId");

export type ActivityId = typeof ActivityId.Type;

export const ClientId = UUIDV7("ClientId");

export type ClientId = typeof ClientId.Type;

export const ProjectId = UUIDV7("ProjectId");

export type ProjectId = typeof ProjectId.Type;

export const TimeEntryId = UUIDV7("TimeEntryId");

export type TimeEntryId = typeof TimeEntryId.Type;

export const IntegrationId = UUIDV7("IntegrationId");

export type IntegrationId = typeof IntegrationId.Type;

export const IntegrationCredentialsId = UUIDV7("IntegrationCredentialsId");

export type IntegrationCredentialsId = typeof IntegrationCredentialsId.Type;

export const ProjectIntegrationId = UUIDV7("ProjectIntegrationId");

export type ProjectIntegrationId = typeof ProjectIntegrationId.Type;

export const ExternalScopeId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalScopeId")
);

export type ExternalScopeId = typeof ExternalScopeId.Type;

export const ExternalProjectId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalProjectId")
);

export type ExternalProjectId = typeof ExternalProjectId.Type;
