import {
  anyWorkspaceMember,
  AuthorizationError,
  generateUuid,
  TaggedCommand,
  TimeEntryId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";
import { WorkspaceMemberNotFoundError } from "#workspace-member";

import {
  ActivityNotAssignableError,
  InvalidTimeEntryIntervalError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
} from "./time-entry-errors.ts";
import { TimeEntry, TimeEntryPatch } from "./time-entry.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeEntryId.make(generateUuid()))
  )
);

export const CreateTimeEntryCommand = TaggedCommand(
  "time-entry/CreateTimeEntry",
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
    access: anyWorkspaceMember,
    rejects: [
      AuthorizationError,
      InvalidTimeEntryIntervalError,
      WorkspaceMemberNotFoundError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
  }
);

export type CreateTimeEntryCommand = typeof CreateTimeEntryCommand.Type;

export const UpdateTimeEntryCommand = TaggedCommand(
  "time-entry/UpdateTimeEntry",
  {
    id: TimeEntryId,
    patch: TimeEntryPatch,
  },
  {
    access: anyWorkspaceMember,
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
  "time-entry/DeleteTimeEntry",
  {
    id: TimeEntryId,
  },
  { access: anyWorkspaceMember, rejects: [TimeEntryNotFoundError] }
);

export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;
