import { Command } from "@recount/event-sourcing";
import { ActivityId, AuthorizationError, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";

import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  TimeEntryNotFoundError,
} from "../time-tracking-errors.ts";
import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./completed-time-entry.ts";

export class TimeEntryProjectChanged extends Schema.TaggedClass<TimeEntryProjectChanged>()(
  "TimeEntryProjectChanged",
  { projectId: Schema.NullOr(ProjectId) }
) {}

export class TimeEntryActivityChanged extends Schema.TaggedClass<TimeEntryActivityChanged>()(
  "TimeEntryActivityChanged",
  { activityId: Schema.NullOr(ActivityId) }
) {}

export class TimeEntryRescheduled extends Schema.TaggedClass<TimeEntryRescheduled>()(
  "TimeEntryRescheduled",
  { startedAt: Schema.DateTimeUtc, stoppedAt: Schema.DateTimeUtc }
) {}

/**
 * Edits a completed Time Entry. Records one event per kind of change, and
 * nothing when the patch changes nothing.
 */
export const EditTimeEntry = Command.make("EditTimeEntry", {
  input: Schema.Struct({
    id: CompletedTimeEntry.fields.id,
    patch: CompletedTimeEntryPatch,
  }),
  events: [
    TimeEntryProjectChanged,
    TimeEntryActivityChanged,
    TimeEntryRescheduled,
  ],
  rejects: [
    TimeEntryNotFoundError,
    CompletedTimeEntryExpectedError,
    InvalidTimeEntryIntervalError,
    ProjectNotFoundError,
    ActivityNotFoundError,
    ActivityNotAssignableError,
    AuthorizationError,
  ],
});
