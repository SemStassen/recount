import { TimeRecordId } from "@recount/kernel";
import { Schema } from "effect";

// Error tags remain rpc/v1 identifiers because they are part of the wire format.

export class UnauthorizedError extends Schema.TaggedError<UnauthorizedError>()(
  "rpc/v1/UnauthorizedError",
  {},
  { httpApiStatus: 401 }
) {}

export class ForbiddenError extends Schema.TaggedError<ForbiddenError>()(
  "rpc/v1/ForbiddenError",
  {},
  { httpApiStatus: 403 }
) {}

export class BadRequestError extends Schema.TaggedError<BadRequestError>()(
  "rpc/v1/BadRequestError",
  {},
  { httpApiStatus: 400 }
) {}

export class InternalServerError extends Schema.TaggedError<InternalServerError>()(
  "rpc/v1/InternalServerError",
  {},
  { httpApiStatus: 500 }
) {}

export class ProjectAlreadyExistsError extends Schema.TaggedError<ProjectAlreadyExistsError>()(
  "rpc/v1/ProjectAlreadyExistsError",
  {},
  { httpApiStatus: 409 }
) {}

export class WorkspaceNotFoundError extends Schema.TaggedError<WorkspaceNotFoundError>()(
  "rpc/v1/WorkspaceNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class ProjectNotFoundError extends Schema.TaggedError<ProjectNotFoundError>()(
  "rpc/v1/ProjectNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class TimeRecordNotFoundError extends Schema.TaggedError<TimeRecordNotFoundError>()(
  "rpc/v1/TimeRecordNotFoundError",
  {},
  { httpApiStatus: 404 }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedError<TimerAlreadyRunningError>()(
  "rpc/v1/TimerAlreadyRunningError",
  {
    runningTimeRecordId: Schema.optionalKey(TimeRecordId),
  },
  { httpApiStatus: 409 }
) {}

export class TimeEntryExpectedError extends Schema.TaggedError<TimeEntryExpectedError>()(
  "rpc/v1/TimeEntryExpectedError",
  {},
  { httpApiStatus: 409 }
) {}
