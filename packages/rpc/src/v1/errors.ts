import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

export class AuthenticationRequiredError extends Schema.TaggedErrorClass<AuthenticationRequiredError>()(
  "rpc/v1/AuthenticationRequiredError",
  {}
) {}

export class WorkspaceNotAccessibleError extends Schema.TaggedErrorClass<WorkspaceNotAccessibleError>()(
  "rpc/v1/WorkspaceNotAccessibleError",
  { workspaceId: WorkspaceId }
) {}

export class InvalidRequestError extends Schema.TaggedErrorClass<InvalidRequestError>()(
  "rpc/v1/InvalidRequestError",
  {}
) {}

export class UnexpectedError extends Schema.TaggedErrorClass<UnexpectedError>()(
  "rpc/v1/UnexpectedError",
  {}
) {}

export class ProjectAlreadyExistsError extends Schema.TaggedErrorClass<ProjectAlreadyExistsError>()(
  "rpc/v1/ProjectAlreadyExistsError",
  { projectId: ProjectId }
) {}

export class ProjectNotFoundError extends Schema.TaggedErrorClass<ProjectNotFoundError>()(
  "rpc/v1/ProjectNotFoundError",
  { projectId: ProjectId }
) {}

export class TimeRecordNotFoundError extends Schema.TaggedErrorClass<TimeRecordNotFoundError>()(
  "rpc/v1/TimeRecordNotFoundError",
  { timeRecordId: TimeRecordId }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedErrorClass<TimerAlreadyRunningError>()(
  "rpc/v1/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    runningTimeRecordId: Schema.optionalKey(TimeRecordId),
  }
) {}

export class TimeEntryExpectedError extends Schema.TaggedErrorClass<TimeEntryExpectedError>()(
  "rpc/v1/TimeEntryExpectedError",
  { timeRecordId: TimeRecordId }
) {}

export const RequestErrors = Schema.Union([
  AuthenticationRequiredError,
  WorkspaceNotAccessibleError,
  InvalidRequestError,
  UnexpectedError,
]);

export const ProjectCreateErrors = Schema.Union([
  RequestErrors,
  ProjectAlreadyExistsError,
]);

export const ProjectUpdateErrors = Schema.Union([
  RequestErrors,
  ProjectNotFoundError,
]);

export const StartTimerErrors = Schema.Union([
  RequestErrors,
  ProjectNotFoundError,
  TimerAlreadyRunningError,
]);

export const StopTimerErrors = Schema.Union([
  RequestErrors,
  TimeRecordNotFoundError,
]);

export const CreateTimeEntryErrors = Schema.Union([
  RequestErrors,
  ProjectNotFoundError,
]);

export const UpdateTimeEntryErrors = Schema.Union([
  RequestErrors,
  ProjectNotFoundError,
  TimeRecordNotFoundError,
  TimeEntryExpectedError,
]);

export const DeleteTimeEntryErrors = Schema.Union([
  RequestErrors,
  TimeRecordNotFoundError,
  TimeEntryExpectedError,
]);
