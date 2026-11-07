import {
  anyMember,
  generateUuid,
  membersWith,
  TaggedCommand,
  TimeEntryId,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";

import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import { Timer } from "./time-entry/timer.ts";
import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  ProjectNotAssignableError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "./time-tracking-errors.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeEntryId.make(generateUuid()))
  )
);

export const StartTimerCommand = TaggedCommand(
  "time-tracking/StartTimer",
  {
    id: GeneratedTimeEntryId,
    projectId: Timer.fields.projectId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    activityId: Timer.fields.activityId.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: Timer.fields.startedAt.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    access: anyMember,
    rejects: [
      TimerAlreadyRunningError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
    ],
  }
);

export type StartTimerCommand = typeof StartTimerCommand.Type;

export const StopTimerCommand = TaggedCommand(
  "time-tracking/StopTimer",
  {
    id: TimeEntryId,
    stoppedAt: CompletedTimeEntry.fields.stoppedAt.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    access: anyMember,
    rejects: [
      TimeEntryNotFoundError,
      TimerExpectedError,
      InvalidTimeEntryIntervalError,
    ],
  }
);

export type StopTimerCommand = typeof StopTimerCommand.Type;

const completedTimeEntryFields = {
  id: GeneratedTimeEntryId,
  projectId: CompletedTimeEntry.fields.projectId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  activityId: CompletedTimeEntry.fields.activityId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: CompletedTimeEntry.fields.startedAt,
  stoppedAt: CompletedTimeEntry.fields.stoppedAt,
};

const completedTimeEntryRejects = [
  InvalidTimeEntryIntervalError,
  ActivityNotFoundError,
  ActivityNotAssignableError,
  ProjectNotFoundError,
  ProjectNotAssignableError,
] as const;

/** Creates a Completed Time Entry of the acting Member. */
export const CreateCompletedTimeEntryCommand = TaggedCommand(
  "time-tracking/CreateCompletedTimeEntry",
  completedTimeEntryFields,
  { access: anyMember, rejects: completedTimeEntryRejects }
);

export type CreateCompletedTimeEntryCommand =
  typeof CreateCompletedTimeEntryCommand.Type;

/** Creates a Completed Time Entry of any Member of the Workspace. */
export const CreateCompletedTimeEntryForMemberCommand = TaggedCommand(
  "time-tracking/CreateCompletedTimeEntryForMember",
  {
    ...completedTimeEntryFields,
    workspaceMemberId: CompletedTimeEntry.fields.workspaceMemberId,
  },
  {
    access: membersWith("manageTimeEntries"),
    rejects: completedTimeEntryRejects,
  }
);

export type CreateCompletedTimeEntryForMemberCommand =
  typeof CreateCompletedTimeEntryForMemberCommand.Type;

export const UpdateCompletedTimeEntryCommand = TaggedCommand(
  "time-tracking/UpdateCompletedTimeEntry",
  {
    id: TimeEntryId,
    patch: CompletedTimeEntryPatch,
  },
  {
    access: anyMember,
    rejects: [
      TimeEntryNotFoundError,
      CompletedTimeEntryExpectedError,
      InvalidTimeEntryIntervalError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      ProjectNotAssignableError,
    ],
  }
);

export type UpdateCompletedTimeEntryCommand =
  typeof UpdateCompletedTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = TaggedCommand(
  "time-tracking/DeleteTimeEntry",
  {
    id: TimeEntryId,
  },
  { access: anyMember, rejects: [TimeEntryNotFoundError] }
);

export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;
