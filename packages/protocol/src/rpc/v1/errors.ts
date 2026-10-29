import { IntegrationId, TimeEntryId } from "@recount/kernel";
import { Schema } from "effect";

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
  { status: Schema.Literals(["accepted", "revoked"]) },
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

export class WorkspaceMemberNotFoundError extends Schema.TaggedError<WorkspaceMemberNotFoundError>()(
  "rpc/v1/WorkspaceMemberNotFoundError",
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

export class NoActiveTimerError extends Schema.TaggedError<NoActiveTimerError>()(
  "rpc/v1/NoActiveTimerError",
  {},
  { httpApiStatus: 409 }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedError<TimerAlreadyRunningError>()(
  "rpc/v1/TimerAlreadyRunningError",
  {
    runningTimerId: Schema.optionalKey(TimeEntryId),
  },
  { httpApiStatus: 409 }
) {}

export class TimerExpectedError extends Schema.TaggedError<TimerExpectedError>()(
  "rpc/v1/TimerExpectedError",
  {},
  { httpApiStatus: 409 }
) {}

export class CompletedTimeEntryExpectedError extends Schema.TaggedError<CompletedTimeEntryExpectedError>()(
  "rpc/v1/CompletedTimeEntryExpectedError",
  {},
  { httpApiStatus: 409 }
) {}

export class InvalidTimeEntryIntervalError extends Schema.TaggedError<InvalidTimeEntryIntervalError>()(
  "rpc/v1/InvalidTimeEntryIntervalError",
  {},
  { httpApiStatus: 422 }
) {}

export class ClientNotAssignableError extends Schema.TaggedError<ClientNotAssignableError>()(
  "rpc/v1/ClientNotAssignableError",
  {},
  { httpApiStatus: 409 }
) {}

export class ActivityNotAssignableError extends Schema.TaggedError<ActivityNotAssignableError>()(
  "rpc/v1/ActivityNotAssignableError",
  {},
  { httpApiStatus: 409 }
) {}

export class ActivityInUseError extends Schema.TaggedError<ActivityInUseError>()(
  "rpc/v1/ActivityInUseError",
  {},
  { httpApiStatus: 409 }
) {}

export class ClientInUseError extends Schema.TaggedError<ClientInUseError>()(
  "rpc/v1/ClientInUseError",
  {},
  { httpApiStatus: 409 }
) {}

export class ProjectInUseError extends Schema.TaggedError<ProjectInUseError>()(
  "rpc/v1/ProjectInUseError",
  {},
  { httpApiStatus: 409 }
) {}

export class ProjectNotAssignableError extends Schema.TaggedError<ProjectNotAssignableError>()(
  "rpc/v1/ProjectNotAssignableError",
  {},
  { httpApiStatus: 409 }
) {}
