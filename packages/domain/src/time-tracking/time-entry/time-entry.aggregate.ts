import { Aggregate } from "@recount/event-sourcing";
import type {
  ActivityId,
  ProjectId,
  WorkspaceId,
  TimeEntryId,
} from "@recount/kernel";
import { AuthorizationError, WorkspaceActor } from "@recount/kernel";
import { Data, DateTime, Effect, Match, Option } from "effect";

import { ActivityLookupRepository } from "#activity";
import { ProjectLookupRepository } from "#project";

import { TimeTrackingPolicy } from "../policy.ts";
import { TimeEntryLookupRepository } from "../time-entry-lookup-repository.ts";
import {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "../time-tracking-errors.ts";
import {
  CompletedTimeEntry,
  createCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./completed-time-entry.ts";
import {
  DeleteTimeEntry,
  TimeEntryDeleted,
} from "./delete-time-entry.command.ts";
import {
  EditTimeEntry,
  TimeEntryActivityChanged,
  TimeEntryProjectChanged,
  TimeEntryRescheduled,
} from "./edit-time-entry.command.ts";
import {
  RecordTimeEntry,
  TimeEntryRecorded,
} from "./record-time-entry.command.ts";
import { StartTimer, TimerStarted } from "./start-timer.command.ts";
import { StopTimer, TimerStopped } from "./stop-timer.command.ts";
import { isCompletedTimeEntry, isTimer } from "./time-entry.ts";
import type { TimeEntry } from "./time-entry.ts";
import { stopTimer, Timer } from "./timer.ts";

/** A Time Entry's lifecycle, as its decisions need it. */
export type TimeEntryState = Data.TaggedEnum<{
  // oxlint-disable-next-line typescript/no-generated-empty-object-type -- A variant without data.
  Unrecorded: Record<never, never>;
  Recorded: {
    readonly workspaceId: WorkspaceId;
    readonly timeEntry: TimeEntry;
  };
  Deleted: { readonly workspaceId: WorkspaceId };
}>;

export const TimeEntryState = Data.taggedEnum<TimeEntryState>();

/** Every Time Entry id starts unrecorded. */
const unrecorded = (): TimeEntryState => TimeEntryState.Unrecorded();

const isRecorded = TimeEntryState.$is("Recorded");

/** Applies a change to a recorded Time Entry. Any other state means a decision recorded an impossible event. */
const updateRecorded = (
  state: TimeEntryState,
  update: (timeEntry: TimeEntry) => TimeEntry
): TimeEntryState => {
  if (!isRecorded(state)) {
    throw new Error(`Time Entry event applied to a ${state._tag} Time Entry`);
  }

  return TimeEntryState.Recorded({
    workspaceId: state.workspaceId,
    timeEntry: update(state.timeEntry),
  });
};

const expectCompleted = (timeEntry: TimeEntry): CompletedTimeEntry => {
  if (!isCompletedTimeEntry(timeEntry)) {
    throw new Error("Time Entry event applied to a running Timer");
  }

  return timeEntry;
};

/** A Time Entry the actor's Workspace can see; others don't exist for it. */
const requireRecorded = (state: TimeEntryState, id: TimeEntryId) =>
  Effect.gen(function* () {
    const actor = yield* WorkspaceActor;

    if (!isRecorded(state) || state.workspaceId !== actor.workspaceId) {
      return yield* new TimeEntryNotFoundError({ timeEntryId: id });
    }

    return state.timeEntry;
  });

/** A new Time Entry id must not have been used before. */
const requireUnrecorded = (state: TimeEntryState, id: TimeEntryId) =>
  TimeEntryState.$is("Unrecorded")(state)
    ? Effect.void
    : Effect.die(new Error(`Time Entry id ${id} is already used`));

const checkProjectAssignment = (projectId: ProjectId) =>
  Effect.gen(function* () {
    const projectLookup = yield* ProjectLookupRepository;

    yield* projectLookup.getById(projectId);
  });

/** Archived Activities can't be newly assigned; existing links stay valid. */
const checkActivityAssignment = (activityId: ActivityId) =>
  Effect.gen(function* () {
    const activityLookup = yield* ActivityLookupRepository;
    const activity = yield* activityLookup.getById(activityId);

    if (activity.archivedAt !== null) {
      return yield* new ActivityNotAssignableError({ activityId: activity.id });
    }

    return yield* Effect.void;
  });

const checkAssignments = (
  assignments: {
    readonly projectId: ProjectId | null;
    readonly activityId: ActivityId | null;
  },
  previous?: TimeEntry
) =>
  Effect.gen(function* () {
    if (
      assignments.projectId !== null &&
      assignments.projectId !== previous?.projectId
    ) {
      yield* checkProjectAssignment(assignments.projectId);
    }

    if (
      assignments.activityId !== null &&
      assignments.activityId !== previous?.activityId
    ) {
      yield* checkActivityAssignment(assignments.activityId);
    }
  });

/** The events for the fields an edit actually changes. */
const editEvents = (before: CompletedTimeEntry, after: CompletedTimeEntry) => [
  ...(after.projectId === before.projectId
    ? []
    : [new TimeEntryProjectChanged({ projectId: after.projectId })]),
  ...(after.activityId === before.activityId
    ? []
    : [new TimeEntryActivityChanged({ activityId: after.activityId })]),
  ...(DateTime.Equivalence(after.startedAt, before.startedAt) &&
  DateTime.Equivalence(after.stoppedAt, before.stoppedAt)
    ? []
    : [
        new TimeEntryRescheduled({
          startedAt: after.startedAt,
          stoppedAt: after.stoppedAt,
        }),
      ]),
];

/** One Time Entry: a running Timer or a completed entry, until deleted. */
export const TimeEntryAggregate = Aggregate.make("TimeEntry", {
  initial: unrecorded(),
  commands: [
    StartTimer,
    StopTimer,
    RecordTimeEntry,
    EditTimeEntry,
    DeleteTimeEntry,
  ],
  evolve: (state, event) =>
    Match.valueTags(event, {
      TimerStarted: (started) =>
        TimeEntryState.Recorded({
          workspaceId: started.workspaceId,
          timeEntry: Timer.make({
            id: started.timeEntryId,
            workspaceMemberId: started.workspaceMemberId,
            projectId: started.projectId,
            activityId: started.activityId,
            startedAt: started.startedAt,
          }),
        }),
      TimeEntryRecorded: (recorded) =>
        TimeEntryState.Recorded({
          workspaceId: recorded.workspaceId,
          timeEntry: CompletedTimeEntry.make({
            id: recorded.timeEntryId,
            workspaceMemberId: recorded.workspaceMemberId,
            projectId: recorded.projectId,
            activityId: recorded.activityId,
            startedAt: recorded.startedAt,
            stoppedAt: recorded.stoppedAt,
          }),
        }),
      TimerStopped: ({ stoppedAt }) =>
        updateRecorded(state, (timeEntry) =>
          CompletedTimeEntry.make({
            id: timeEntry.id,
            workspaceMemberId: timeEntry.workspaceMemberId,
            projectId: timeEntry.projectId,
            activityId: timeEntry.activityId,
            startedAt: timeEntry.startedAt,
            stoppedAt,
          })
        ),
      TimeEntryProjectChanged: ({ projectId }) =>
        updateRecorded(state, (timeEntry) => ({ ...timeEntry, projectId })),
      TimeEntryActivityChanged: ({ activityId }) =>
        updateRecorded(state, (timeEntry) => ({ ...timeEntry, activityId })),
      TimeEntryRescheduled: ({ startedAt, stoppedAt }) =>
        updateRecorded(state, (timeEntry) =>
          CompletedTimeEntry.make({
            ...expectCompleted(timeEntry),
            startedAt,
            stoppedAt,
          })
        ),
      TimeEntryDeleted: () => {
        if (!isRecorded(state)) {
          throw new Error(
            `TimeEntryDeleted applied to a ${state._tag} Time Entry`
          );
        }

        return TimeEntryState.Deleted({ workspaceId: state.workspaceId });
      },
    }),
  decide: {
    StartTimer: (state, input) =>
      Effect.gen(function* () {
        const actor = yield* WorkspaceActor;
        const timeEntryLookup = yield* TimeEntryLookupRepository;

        yield* requireUnrecorded(state, input.id);

        const running = yield* timeEntryLookup.findActiveTimer(
          actor.workspaceMemberId
        );

        if (Option.isSome(running)) {
          return yield* new TimerAlreadyRunningError({
            workspaceMemberId: actor.workspaceMemberId,
            timerId: running.value.id,
          });
        }

        yield* checkAssignments(input);

        return [
          new TimerStarted({
            timeEntryId: input.id,
            projectId: input.projectId,
            activityId: input.activityId,
            startedAt: input.startedAt,
            workspaceId: actor.workspaceId,
            workspaceMemberId: actor.workspaceMemberId,
          }),
        ];
      }),
    StopTimer: (state, input) =>
      Effect.gen(function* () {
        const actor = yield* WorkspaceActor;
        const timeEntry = yield* requireRecorded(state, input.id);

        if (!isTimer(timeEntry)) {
          return yield* new TimerExpectedError({ timeEntryId: input.id });
        }

        if (!TimeTrackingPolicy.canStopTimer(actor, timeEntry)) {
          return yield* new AuthorizationError();
        }

        yield* stopTimer(timeEntry, input.stoppedAt);

        return [new TimerStopped({ stoppedAt: input.stoppedAt })];
      }),
    RecordTimeEntry: (state, input) =>
      Effect.gen(function* () {
        const actor = yield* WorkspaceActor;

        yield* requireUnrecorded(state, input.id);

        const timeEntry = yield* createCompletedTimeEntry({
          ...input,
          workspaceMemberId: actor.workspaceMemberId,
        });

        yield* checkAssignments(timeEntry);

        return [
          new TimeEntryRecorded({
            timeEntryId: input.id,
            projectId: input.projectId,
            activityId: input.activityId,
            startedAt: input.startedAt,
            stoppedAt: input.stoppedAt,
            workspaceId: actor.workspaceId,
            workspaceMemberId: actor.workspaceMemberId,
          }),
        ];
      }),
    EditTimeEntry: (state, input) =>
      Effect.gen(function* () {
        const actor = yield* WorkspaceActor;
        const timeEntry = yield* requireRecorded(state, input.id);

        if (!isCompletedTimeEntry(timeEntry)) {
          return yield* new CompletedTimeEntryExpectedError({
            timeEntryId: input.id,
          });
        }

        if (!TimeTrackingPolicy.canUpdateTimeEntry(actor, timeEntry)) {
          return yield* new AuthorizationError();
        }

        const updated = yield* updateCompletedTimeEntry(timeEntry, input.patch);

        yield* checkAssignments(updated, timeEntry);

        return editEvents(timeEntry, updated);
      }),
    DeleteTimeEntry: (state, input) =>
      Effect.gen(function* () {
        const actor = yield* WorkspaceActor;
        const timeEntry = yield* requireRecorded(state, input.id);

        if (!TimeTrackingPolicy.canDeleteTimeEntry(actor, timeEntry)) {
          return yield* new AuthorizationError();
        }

        return [new TimeEntryDeleted()];
      }),
  },
});

/** Every fact a Time Entry records. */
export type TimeEntryEvent = Aggregate.EventOf<typeof TimeEntryAggregate>;
