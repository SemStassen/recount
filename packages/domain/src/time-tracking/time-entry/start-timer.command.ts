import { Command } from "@recount/event-sourcing";
import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";

import {
  ActivityNotAssignableError,
  TimerAlreadyRunningError,
} from "../time-tracking-errors.ts";
import { Timer } from "./timer.ts";

export class TimerStarted extends Schema.TaggedClass<TimerStarted>()(
  "TimerStarted",
  {
    timeEntryId: TimeEntryId,
    workspaceId: WorkspaceId,
    workspaceMemberId: WorkspaceMemberId,
    projectId: Schema.NullOr(ProjectId),
    activityId: Schema.NullOr(ActivityId),
    startedAt: Schema.DateTimeUtc,
  }
) {}

/** Starts the acting Member's Timer; a Member runs at most one. */
export const StartTimer = Command.make("StartTimer", {
  input: Schema.Struct({
    id: Timer.fields.id,
    projectId: Timer.fields.projectId,
    activityId: Timer.fields.activityId,
    startedAt: Timer.fields.startedAt,
  }),
  events: [TimerStarted],
  rejects: [
    TimerAlreadyRunningError,
    ProjectNotFoundError,
    ActivityNotFoundError,
    ActivityNotAssignableError,
  ],
});
