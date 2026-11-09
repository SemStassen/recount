import {
  anyMember,
  AuthorizationError,
  generateUuid,
  TaggedCommand,
  TimeEntryId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";

import { TimeEntry, TimeEntryPatch } from "./time-entry/time-entry.ts";
import {
  ActivityNotAssignableError,
  InvalidTimeEntryIntervalError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
} from "./time-tracking-errors.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeEntryId.make(generateUuid()))
  )
);

/** Creates a Time Entry of the named Member: the acting Member's own, or any with `manageTimeEntries`. */
export const CreateTimeEntryCommand = TaggedCommand(
  "time-tracking/CreateTimeEntry",
  {
    id: GeneratedTimeEntryId,
    workspaceMemberId: TimeEntry.fields.workspaceMemberId,
    projectId: TimeEntry.fields.projectId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    activityId: TimeEntry.fields.activityId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: TimeEntry.fields.startedAt,
    stoppedAt: TimeEntry.fields.stoppedAt,
    notes: TimeEntry.fields.notes.pipe(
      Schema.withConstructorDefault(Effect.succeed(""))
    ),
  },
  {
    access: anyMember,
    rejects: [
      AuthorizationError,
      InvalidTimeEntryIntervalError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
  }
);

export type CreateTimeEntryCommand = typeof CreateTimeEntryCommand.Type;

export const UpdateTimeEntryCommand = TaggedCommand(
  "time-tracking/UpdateTimeEntry",
  {
    id: TimeEntryId,
    patch: TimeEntryPatch,
  },
  {
    access: anyMember,
    rejects: [
      TimeEntryNotFoundError,
      InvalidTimeEntryIntervalError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
  }
);

export type UpdateTimeEntryCommand = typeof UpdateTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = TaggedCommand(
  "time-tracking/DeleteTimeEntry",
  {
    id: TimeEntryId,
  },
  { access: anyMember, rejects: [TimeEntryNotFoundError] }
);

export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;
