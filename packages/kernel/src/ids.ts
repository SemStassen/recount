import { Schema } from "effect";

const UuidV7 = Schema.String.check(Schema.isUUID(7));

export const UserId = UuidV7.pipe(Schema.brand("UserId"));

export type UserId = typeof UserId.Type;

export const SessionId = UuidV7.pipe(Schema.brand("SessionId"));

export type SessionId = typeof SessionId.Type;

export const WorkspaceId = UuidV7.pipe(Schema.brand("WorkspaceId"));

export type WorkspaceId = typeof WorkspaceId.Type;

export const WorkspaceMemberId = UuidV7.pipe(Schema.brand("WorkspaceMemberId"));

export type WorkspaceMemberId = typeof WorkspaceMemberId.Type;

export const WorkspaceInvitationId = UuidV7.pipe(
  Schema.brand("WorkspaceInvitationId")
);

export type WorkspaceInvitationId = typeof WorkspaceInvitationId.Type;

export const FileId = UuidV7.pipe(Schema.brand("FileId"));

export type FileId = typeof FileId.Type;

export const ActivityId = UuidV7.pipe(Schema.brand("ActivityId"));

export type ActivityId = typeof ActivityId.Type;

export const ClientId = UuidV7.pipe(Schema.brand("ClientId"));

export type ClientId = typeof ClientId.Type;

export const ProjectId = UuidV7.pipe(Schema.brand("ProjectId"));

export type ProjectId = typeof ProjectId.Type;

export const TimeEntryId = UuidV7.pipe(Schema.brand("TimeEntryId"));

export type TimeEntryId = typeof TimeEntryId.Type;

export const SpendId = UuidV7.pipe(Schema.brand("SpendId"));

export type SpendId = typeof SpendId.Type;

export const IntegrationId = UuidV7.pipe(Schema.brand("IntegrationId"));

export type IntegrationId = typeof IntegrationId.Type;

export const IntegrationCredentialsId = UuidV7.pipe(
  Schema.brand("IntegrationCredentialsId")
);

export type IntegrationCredentialsId = typeof IntegrationCredentialsId.Type;

export const ExternalScopeId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalScopeId")
);

export type ExternalScopeId = typeof ExternalScopeId.Type;

export const ExternalProjectId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalProjectId")
);

export type ExternalProjectId = typeof ExternalProjectId.Type;

export const ExternalClientId = Schema.NonEmptyString.pipe(
  Schema.brand("ExternalClientId")
);

export type ExternalClientId = typeof ExternalClientId.Type;

export const CommandId = UuidV7.pipe(Schema.brand("CommandId"));

export type CommandId = typeof CommandId.Type;
