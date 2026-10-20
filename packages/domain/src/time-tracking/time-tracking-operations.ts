import { ConcurrencyConflictError, EventStore } from "@recount/event-sourcing";
import type { Receipt } from "@recount/event-sourcing";
import type { AuthorizationError, TimeEntryId } from "@recount/kernel";
import {
  CommandId,
  generateUUID,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";

import type {
  ActivityLookupRepository,
  ActivityNotFoundError,
} from "#activity";
import type { ProjectLookupRepository, ProjectNotFoundError } from "#project";

import { TimeEntryLookupRepository } from "./time-entry-lookup-repository.ts";
import type {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import { DeleteTimeEntry } from "./time-entry/delete-time-entry.command.ts";
import { EditTimeEntry } from "./time-entry/edit-time-entry.command.ts";
import { RecordTimeEntry } from "./time-entry/record-time-entry.command.ts";
import { StartTimer } from "./time-entry/start-timer.command.ts";
import { StopTimer } from "./time-entry/stop-timer.command.ts";
import {
  TimeEntryAggregate,
  TimeEntryState,
} from "./time-entry/time-entry.aggregate.ts";
import { isCompletedTimeEntry, isTimer } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";
import type {
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "./time-tracking-errors.ts";
import { NoActiveTimerError } from "./time-tracking-errors.ts";

/** What the Time Entry decisions read. */
type DecisionServices =
  | WorkspaceActor
  | ActivityLookupRepository
  | ProjectLookupRepository
  | TimeEntryLookupRepository;

/** Reused when a caller retries, so the retry returns the original result. */
interface Idempotent {
  readonly commandId?: CommandId;
}

const recordedEntry = <Event>({ state }: Receipt<TimeEntryState, Event>) =>
  TimeEntryState.$match(state, {
    Recorded: ({ timeEntry }) => Effect.succeed(timeEntry),
    Unrecorded: () => Effect.die(new Error("Expected a recorded Time Entry")),
    Deleted: () => Effect.die(new Error("Expected a recorded Time Entry")),
  });

const expectTimer = <Event>(receipt: Receipt<TimeEntryState, Event>) =>
  Effect.filterOrElse(recordedEntry(receipt), isTimer, () =>
    Effect.die(new Error("Expected a running Timer"))
  );

const expectCompletedTimeEntry = <Event>(
  receipt: Receipt<TimeEntryState, Event>
) =>
  Effect.filterOrElse(recordedEntry(receipt), isCompletedTimeEntry, () =>
    Effect.die(new Error("Expected a completed Time Entry"))
  );

interface TimeTrackingOperationsShape {
  readonly startTimer: (
    input: Pick<Timer, "id" | "projectId" | "activityId" | "startedAt"> &
      Idempotent
  ) => Effect.Effect<
    Timer,
    | TimerAlreadyRunningError
    | ProjectNotFoundError
    | ActivityNotFoundError
    | ActivityNotAssignableError
  >;
  readonly stopTimer: (
    input: {
      /** The Timer to stop; the acting Member's running Timer when omitted. */
      readonly id?: TimeEntryId;
      readonly stoppedAt: CompletedTimeEntry["stoppedAt"];
    } & Idempotent
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | TimerExpectedError
    | NoActiveTimerError
    | InvalidTimeEntryIntervalError
    | AuthorizationError
  >;
  readonly createCompletedTimeEntry: (
    input: Pick<
      CompletedTimeEntry,
      "id" | "projectId" | "activityId" | "startedAt" | "stoppedAt"
    > &
      Idempotent
  ) => Effect.Effect<
    CompletedTimeEntry,
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | ProjectNotFoundError
  >;
  readonly updateCompletedTimeEntry: (
    input: {
      readonly id: TimeEntryId;
      readonly patch: CompletedTimeEntryPatch;
    } & Idempotent
  ) => Effect.Effect<
    CompletedTimeEntry,
    | TimeEntryNotFoundError
    | CompletedTimeEntryExpectedError
    | InvalidTimeEntryIntervalError
    | ActivityNotFoundError
    | ActivityNotAssignableError
    | AuthorizationError
    | ProjectNotFoundError
  >;
  readonly deleteTimeEntry: (
    input: { readonly id: TimeEntryId } & Idempotent
  ) => Effect.Effect<void, TimeEntryNotFoundError | AuthorizationError>;
}

/**
 * Time Tracking writes. Each decides a command on the Time Entry's event
 * stream; the Time Entry read model is updated in the same transaction.
 */
export class TimeTrackingOperations extends Context.Service<
  TimeTrackingOperations,
  TimeTrackingOperationsShape
>()("@recount/time-tracking/TimeTrackingOperations") {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const eventStore = yield* EventStore;
      const transaction = yield* Transaction;
      const timeEntryLookup = yield* TimeEntryLookupRepository;

      const decisionContext = yield* Effect.context<DecisionServices>();

      const execute = <A, E, R extends DecisionServices>(
        effect: Effect.Effect<A, E, R>
      ) =>
        transaction.run(
          effect.pipe(
            // Contention past the store's retries is not the caller's to handle.
            Effect.catchIf(Schema.is(ConcurrencyConflictError), Effect.die),
            Effect.provideContext(decisionContext)
          )
        );

      const options = <Input>(
        id: TimeEntryId,
        commandId: CommandId | undefined,
        input: Input
      ) => ({
        streamId: id,
        commandId: commandId ?? CommandId.make(generateUUID()),
        input,
        metadata: { workspaceMemberId: workspaceActor.workspaceMemberId },
      });

      const findActiveTimerId = timeEntryLookup
        .findActiveTimer(workspaceActor.workspaceMemberId)
        .pipe(
          Effect.flatMap(
            Option.match({
              onNone: () =>
                Effect.fail(
                  new NoActiveTimerError({
                    workspaceMemberId: workspaceActor.workspaceMemberId,
                  })
                ),
              onSome: (row) => Effect.succeed(row.id),
            })
          )
        );

      return TimeTrackingOperations.of({
        startTimer: Effect.fn("TimeTrackingOperations.startTimer")(function* ({
          commandId,
          ...input
        }) {
          return yield* eventStore
            .execute(
              TimeEntryAggregate,
              StartTimer,
              options(input.id, commandId, input)
            )
            .pipe(execute, Effect.flatMap(expectTimer));
        }),
        stopTimer: Effect.fn("TimeTrackingOperations.stopTimer")(function* ({
          id,
          stoppedAt,
          commandId,
        }) {
          return yield* Effect.gen(function* () {
            const timerId = id ?? (yield* findActiveTimerId);

            return yield* eventStore.execute(
              TimeEntryAggregate,
              StopTimer,
              options(timerId, commandId, { id: timerId, stoppedAt })
            );
          }).pipe(execute, Effect.flatMap(expectCompletedTimeEntry));
        }),
        createCompletedTimeEntry: Effect.fn(
          "TimeTrackingOperations.createCompletedTimeEntry"
        )(function* ({ commandId, ...input }) {
          return yield* eventStore
            .execute(
              TimeEntryAggregate,
              RecordTimeEntry,
              options(input.id, commandId, input)
            )
            .pipe(execute, Effect.flatMap(expectCompletedTimeEntry));
        }),
        updateCompletedTimeEntry: Effect.fn(
          "TimeTrackingOperations.updateCompletedTimeEntry"
        )(function* ({ commandId, ...input }) {
          return yield* eventStore
            .execute(
              TimeEntryAggregate,
              EditTimeEntry,
              options(input.id, commandId, input)
            )
            .pipe(execute, Effect.flatMap(expectCompletedTimeEntry));
        }),
        deleteTimeEntry: Effect.fn("TimeTrackingOperations.deleteTimeEntry")(
          function* ({ commandId, ...input }) {
            yield* eventStore
              .execute(
                TimeEntryAggregate,
                DeleteTimeEntry,
                options(input.id, commandId, input)
              )
              .pipe(execute);
          }
        ),
      });
    })
  );
}
