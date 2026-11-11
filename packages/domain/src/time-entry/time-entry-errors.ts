import { ActivityId, ProjectId, TimeEntryId } from "@recount/kernel";
import { Schema } from "effect";

export class TimeEntryNotFoundError extends Schema.TaggedError<TimeEntryNotFoundError>()(
  "time-entry/TimeEntryNotFoundError",
  { timeEntryId: TimeEntryId }
) {}

export class InvalidTimeEntryIntervalError extends Schema.TaggedError<InvalidTimeEntryIntervalError>()(
  "time-entry/InvalidTimeEntryIntervalError",
  {}
) {}

export class ActivityNotAssignableError extends Schema.TaggedError<ActivityNotAssignableError>()(
  "time-entry/ActivityNotAssignableError",
  { activityId: ActivityId }
) {}

export class ProjectNotAssignableError extends Schema.TaggedError<ProjectNotAssignableError>()(
  "time-entry/ProjectNotAssignableError",
  { projectId: ProjectId }
) {}
