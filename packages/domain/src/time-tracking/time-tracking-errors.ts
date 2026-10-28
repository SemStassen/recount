import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

export class TimeEntryNotFoundError extends Schema.TaggedError<TimeEntryNotFoundError>()(
  "time-tracking/TimeEntryNotFoundError",
  { timeEntryId: TimeEntryId }
) {}

export class TimerExpectedError extends Schema.TaggedError<TimerExpectedError>()(
  "time-tracking/TimerExpectedError",
  { timeEntryId: TimeEntryId }
) {}

export class CompletedTimeEntryExpectedError extends Schema.TaggedError<CompletedTimeEntryExpectedError>()(
  "time-tracking/CompletedTimeEntryExpectedError",
  { timeEntryId: TimeEntryId }
) {}

export class NoActiveTimerError extends Schema.TaggedError<NoActiveTimerError>()(
  "time-tracking/NoActiveTimerError",
  {
    workspaceMemberId: WorkspaceMemberId,
  }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedError<TimerAlreadyRunningError>()(
  "time-tracking/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    timerId: TimeEntryId,
  }
) {}

export class InvalidTimeEntryIntervalError extends Schema.TaggedError<InvalidTimeEntryIntervalError>()(
  "time-tracking/InvalidTimeEntryIntervalError",
  {}
) {}

export class ActivityNotAssignableError extends Schema.TaggedError<ActivityNotAssignableError>()(
  "time-tracking/ActivityNotAssignableError",
  { activityId: ActivityId }
) {}

export class ProjectNotAssignableError extends Schema.TaggedError<ProjectNotAssignableError>()(
  "time-tracking/ProjectNotAssignableError",
  { projectId: ProjectId }
) {}
