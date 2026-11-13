import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

import { WorkspaceInvitationStatus } from "./workspace-invitation.ts";

export class TooManyRequestsError extends Schema.TaggedError<TooManyRequestsError>()(
  "rpc/v1/TooManyRequestsError",
  {},
  { httpApiStatus: 429 }
) {}

export class WorkspaceNotFoundError extends Schema.TaggedError<WorkspaceNotFoundError>()(
  "rpc/v1/WorkspaceNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class WorkspaceInvitationNotFoundError extends Schema.TaggedError<WorkspaceInvitationNotFoundError>()(
  "rpc/v1/WorkspaceInvitationNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class WorkspaceInvitationNotPendingError extends Schema.TaggedError<WorkspaceInvitationNotPendingError>()(
  "rpc/v1/WorkspaceInvitationNotPendingError",
  { status: WorkspaceInvitationStatus.pick(["accepted", "revoked"]) },
  { httpApiStatus: 409 }
) {}

export class WorkspaceInvitationExpiredError extends Schema.TaggedError<WorkspaceInvitationExpiredError>()(
  "rpc/v1/WorkspaceInvitationExpiredError",
  {},
  { httpApiStatus: 409 }
) {}

export class WorkspaceInvitationAlreadyMemberError extends Schema.TaggedError<WorkspaceInvitationAlreadyMemberError>()(
  "rpc/v1/WorkspaceInvitationAlreadyMemberError",
  {},
  { httpApiStatus: 409 }
) {}

export class WorkspaceSlugTakenError extends Schema.TaggedError<WorkspaceSlugTakenError>()(
  "rpc/v1/WorkspaceSlugTakenError",
  {},
  { httpApiStatus: 409 }
) {}

export class ActivityNotFoundError extends Schema.TaggedError<ActivityNotFoundError>()(
  "rpc/v1/ActivityNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class ClientNotFoundError extends Schema.TaggedError<ClientNotFoundError>()(
  "rpc/v1/ClientNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "rpc/v1/ProjectNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class IntegrationNotFoundError extends Schema.TaggedError<IntegrationNotFoundError>()(
  "rpc/v1/IntegrationNotFoundError",
  { integrationId: IntegrationId },
  { httpApiStatus: 404 }
) {}

export class TimeEntryNotFoundError extends Schema.TaggedError<TimeEntryNotFoundError>()(
  "rpc/v1/TimeEntryNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "rpc/v1/WorkspaceMemberNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class LastWorkspaceOwnerError extends Schema.TaggedError<LastWorkspaceOwnerError>()(
  "rpc/v1/LastWorkspaceOwnerError",
  {},
  { httpApiStatus: 409 }
) {}
