import {
  generateUuid,
  TimeEntryId,
  WorkspaceCommand,
  workspaceMembersWith,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";
import { WorkspaceMemberNotFoundError } from "#workspace-member";

import {
  ActivityNotAssignableError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
} from "./time-entry-errors.ts";
import { TimeEntry, TimeEntryPatch } from "./time-entry.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeEntryId.make(generateUuid()))
  )
);

export const CreateTimeEntryCommand = WorkspaceCommand(
  "time-entry/CreateTimeEntry",
  {
    timeEntryId: GeneratedTimeEntryId,
    workspaceMemberId: TimeEntry.fields.workspaceMemberId,
    projectId: TimeEntry.fields.projectId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    activityId: TimeEntry.fields.activityId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    interval: TimeEntry.fields.interval,
    notes: TimeEntry.fields.notes.pipe(
      Schema.withConstructorDefault(Effect.succeed(""))
    ),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("time-entry:write-own"),
    rejects: [
      WorkspaceMemberNotFoundError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
    success: TimeEntry,
  }
);

export type CreateTimeEntryCommand = typeof CreateTimeEntryCommand.Type;

export const UpdateTimeEntryCommand = WorkspaceCommand(
  "time-entry/UpdateTimeEntry",
  {
    timeEntryId: TimeEntryId,
    patch: TimeEntryPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("time-entry:write-own"),
    rejects: [
      TimeEntryNotFoundError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
    success: TimeEntry,
  }
);

export type UpdateTimeEntryCommand = typeof UpdateTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = WorkspaceCommand(
  "time-entry/DeleteTimeEntry",
  {
    timeEntryId: TimeEntryId,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("time-entry:write-own"),
    rejects: [TimeEntryNotFoundError],
    success: Schema.Void,
  }
);

export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;
