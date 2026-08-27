import { TimeRecordId } from "@recount/kernel";
import { Schema } from "effect";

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

export class InvalidTimeEntryIntervalError extends Schema.TaggedError<InvalidTimeEntryIntervalError>()(
  "rpc/v1/InvalidTimeEntryIntervalError",
  {},
  { httpApiStatus: 422 }
) {}
