import { ActivityId, ProjectId, TimeEntryId } from "@recount/kernel";
import { Schema } from "effect";

export class TimeEntryNotFoundError extends Schema.TaggedError<TimeEntryNotFoundError>()(
  "time-tracking/TimeEntryNotFoundError",
  { timeEntryId: TimeEntryId }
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
