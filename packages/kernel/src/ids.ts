import { Schema } from "effect";

const UUIDV7 = Schema.String.check(Schema.isUUID(7));

export const UserId = UUIDV7.pipe(Schema.brand("UserId"));

export type UserId = typeof UserId.Type;

export const SessionId = UUIDV7.pipe(Schema.brand("SessionId"));

export type SessionId = typeof SessionId.Type;

export const WorkspaceId = UUIDV7.pipe(Schema.brand("WorkspaceId"));

export type WorkspaceId = typeof WorkspaceId.Type;

export const WorkspaceMemberId = UUIDV7.pipe(Schema.brand("WorkspaceMemberId"));

export type WorkspaceMemberId = typeof WorkspaceMemberId.Type;

export const WorkspaceInvitationId = UUIDV7.pipe(
  Schema.brand("WorkspaceInvitationId")
);

export type WorkspaceInvitationId = typeof WorkspaceInvitationId.Type;

export const ActivityId = UUIDV7.pipe(Schema.brand("ActivityId"));

export type ActivityId = typeof ActivityId.Type;

export const ClientId = UUIDV7.pipe(Schema.brand("ClientId"));

export type ClientId = typeof ClientId.Type;

export const ProjectId = UUIDV7.pipe(Schema.brand("ProjectId"));

export type ProjectId = typeof ProjectId.Type;

export const TimeEntryId = UUIDV7.pipe(Schema.brand("TimeEntryId"));

export type TimeEntryId = typeof TimeEntryId.Type;

export const IntegrationId = UUIDV7.pipe(Schema.brand("IntegrationId"));

export type IntegrationId = typeof IntegrationId.Type;

export const IntegrationCredentialsId = UUIDV7.pipe(
  Schema.brand("IntegrationCredentialsId")
);

export type IntegrationCredentialsId = typeof IntegrationCredentialsId.Type;

export const ProjectIntegrationId = UUIDV7.pipe(
  Schema.brand("ProjectIntegrationId")
);

export type ProjectIntegrationId = typeof ProjectIntegrationId.Type;

export const ExternalScopeId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalScopeId")
);

export type ExternalScopeId = typeof ExternalScopeId.Type;

export const ExternalProjectId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalProjectId")
);

export type ExternalProjectId = typeof ExternalProjectId.Type;

/** Identifies one attempt at a write, so a retry returns the original result. */
export const CommandId = UUIDV7.pipe(Schema.brand("CommandId"));

export type CommandId = typeof CommandId.Type;
