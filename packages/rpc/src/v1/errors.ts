import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

export class UnauthorizedError extends Schema.TaggedErrorClass<UnauthorizedError>()(
  "rpc/v1/UnauthorizedError",
  {},
  { httpApiStatus: 401 }
) {}

export class ForbiddenError extends Schema.TaggedErrorClass<ForbiddenError>()(
  "rpc/v1/ForbiddenError",
  { workspaceId: WorkspaceId },
  { httpApiStatus: 403 }
) {}

export class BadRequestError extends Schema.TaggedErrorClass<BadRequestError>()(
  "rpc/v1/BadRequestError",
  {},
  { httpApiStatus: 400 }
) {}

export class InternalServerError extends Schema.TaggedErrorClass<InternalServerError>()(
  "rpc/v1/InternalServerError",
  {},
  { httpApiStatus: 500 }
) {}

export class ProjectAlreadyExistsError extends Schema.TaggedErrorClass<ProjectAlreadyExistsError>()(
  "rpc/v1/ProjectAlreadyExistsError",
  { projectId: ProjectId },
  { httpApiStatus: 409 }
) {}

export class ProjectNotFoundError extends Schema.TaggedErrorClass<ProjectNotFoundError>()(
  "rpc/v1/ProjectNotFoundError",
  { projectId: ProjectId },
  { httpApiStatus: 404 }
) {}

export class TimeRecordNotFoundError extends Schema.TaggedErrorClass<TimeRecordNotFoundError>()(
  "rpc/v1/TimeRecordNotFoundError",
  { timeRecordId: TimeRecordId },
  { httpApiStatus: 404 }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedErrorClass<TimerAlreadyRunningError>()(
  "rpc/v1/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    runningTimeRecordId: Schema.optionalKey(TimeRecordId),
  },
  { httpApiStatus: 409 }
) {}

export class TimeEntryExpectedError extends Schema.TaggedErrorClass<TimeEntryExpectedError>()(
  "rpc/v1/TimeEntryExpectedError",
  { timeRecordId: TimeRecordId },
  { httpApiStatus: 409 }
) {}
