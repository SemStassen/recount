import { WorkspaceInvitationNotPendingError as DomainWorkspaceInvitationNotPendingError } from "@recount/domain/workspace-invitation";
import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

export class TooManyRequestsError extends Schema.TaggedError<TooManyRequestsError>()(
  "rpc/TooManyRequestsError",
  {},
  { httpApiStatus: 429 }
) {}

export class WorkspaceNotFoundError extends Schema.TaggedError<WorkspaceNotFoundError>()(
  "rpc/WorkspaceNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class WorkspaceInvitationNotFoundError extends Schema.TaggedError<WorkspaceInvitationNotFoundError>()(
  "rpc/WorkspaceInvitationNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class WorkspaceInvitationNotPendingError extends Schema.TaggedError<WorkspaceInvitationNotPendingError>()(
  "rpc/WorkspaceInvitationNotPendingError",
  { status: DomainWorkspaceInvitationNotPendingError.fields.status },
  { httpApiStatus: 409 }
) {}

export class WorkspaceInvitationExpiredError extends Schema.TaggedError<WorkspaceInvitationExpiredError>()(
  "rpc/WorkspaceInvitationExpiredError",
  {},
  { httpApiStatus: 409 }
) {}

export class WorkspaceInvitationAlreadyMemberError extends Schema.TaggedError<WorkspaceInvitationAlreadyMemberError>()(
  "rpc/WorkspaceInvitationAlreadyMemberError",
  {},
  { httpApiStatus: 409 }
) {}

export class WorkspaceSlugTakenError extends Schema.TaggedError<WorkspaceSlugTakenError>()(
  "rpc/WorkspaceSlugTakenError",
  {},
  { httpApiStatus: 409 }
) {}

export class ActivityNotFoundError extends Schema.TaggedError<ActivityNotFoundError>()(
  "rpc/ActivityNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class ClientNotFoundError extends Schema.TaggedError<ClientNotFoundError>()(
  "rpc/ClientNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "rpc/ProjectNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class IntegrationNotFoundError extends Schema.TaggedError<IntegrationNotFoundError>()(
  "rpc/IntegrationNotFoundError",
  { integrationId: IntegrationId },
  { httpApiStatus: 404 }
) {}

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "rpc/WorkspaceMemberNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class LastWorkspaceOwnerError extends Schema.TaggedError<LastWorkspaceOwnerError>()(
  "rpc/LastWorkspaceOwnerError",
  {},
  { httpApiStatus: 409 }
) {}
