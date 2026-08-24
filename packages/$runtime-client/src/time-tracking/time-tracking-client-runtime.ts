import type { ProjectNotFoundError } from "@recount/project";
import type {
  TimeEntryExpectedError,
  TimerAlreadyRunningError,
  TimeRecordScope,
} from "@recount/time-tracking";
import {
  Timer,
  TimeEntry,
  createTimeEntry,
  TimeRecord,
  isTimer,
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeRecordNotFoundError,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import type { Option } from "effect";
import {
  Context,
  Effect,
  Exit,
  Layer,
  Ref,
  Result,
  Schema,
  Semaphore,
  Stream,
  SubscriptionRef,
} from "effect";

import { materialize } from "../materialize.ts";
import {
  removeTimeRecord,
  setTimeRecord,
  timeEntries,
  timer,
  timeRecordState,
} from "./time-tracking-client-state.ts";
import type {
  MaterializedCommand,
  State,
} from "./time-tracking-client-state.ts";

/**
 * Caller intents: their commands with generated/defaulted fields made
 * absentable. Re-decoding a materialized command preserves its values.
 */
export const StartTimerIntent = StartTimer.Command.mapFields((fields) => ({
  ...fields,
  id: Schema.optionalKey(fields.id),
  startedAt: Schema.optionalKey(fields.startedAt),
}));

export const StopTimerIntent = StopTimer.Command.mapFields((fields) => ({
  ...fields,
  stoppedAt: Schema.optionalKey(fields.stoppedAt),
}));

export const CreateTimeEntryIntent = CreateTimeEntry.Command.mapFields(
  (fields) => ({
    ...fields,
    id: Schema.optionalKey(fields.id),
  })
);

export class TimeTrackingTransportError extends Schema.TaggedError<TimeTrackingTransportError>()(
  "time-tracking/TimeTrackingTransportError",
  { cause: Schema.Unknown }
) {}

export class TimeTrackingTransport extends Context.Service<
  TimeTrackingTransport,
  {
    readonly startTimer: (
      command: typeof StartTimer.Command.Type
    ) => Effect.Effect<
      unknown,
      | ProjectNotFoundError
      | TimerAlreadyRunningError
      | TimeTrackingTransportError
    >;
    readonly stopTimer: (
      command: typeof StopTimer.Command.Type
    ) => Effect.Effect<
      unknown,
      Schema.SchemaError | TimeRecordNotFoundError | TimeTrackingTransportError
    >;
    readonly createTimeEntry: (
      command: typeof CreateTimeEntry.Command.Type
    ) => Effect.Effect<
      unknown,
      ProjectNotFoundError | Schema.SchemaError | TimeTrackingTransportError
    >;
    readonly updateTimeEntry: (
      command: typeof UpdateTimeEntry.Command.Type
    ) => Effect.Effect<
      unknown,
      | TimeEntryExpectedError
      | ProjectNotFoundError
      | Schema.SchemaError
      | TimeRecordNotFoundError
      | TimeTrackingTransportError
    >;
    readonly deleteTimeEntry: (
      command: typeof DeleteTimeEntry.Command.Type
    ) => Effect.Effect<
      unknown,
      | TimeEntryExpectedError
      | TimeRecordNotFoundError
      | TimeTrackingTransportError
    >;
  }
>()("@recount/runtime-client/TimeTrackingTransport") {}

type RuntimeError<E> = E | Schema.SchemaError | TimeTrackingTransportError;

interface TimeTrackingClientShape {
  readonly timeRecords: Effect.Effect<ReadonlyArray<TimeRecord>>;
  readonly timeRecordChanges: Stream.Stream<ReadonlyArray<TimeRecord>>;
  readonly timer: Effect.Effect<Option.Option<Timer>>;
  readonly timerChanges: Stream.Stream<Option.Option<Timer>>;
  readonly timeEntries: Effect.Effect<ReadonlyArray<TimeEntry>>;
  readonly timeEntryChanges: Stream.Stream<ReadonlyArray<TimeEntry>>;
  readonly startTimer: (
    input: unknown
  ) => Effect.Effect<
    Timer,
    RuntimeError<ProjectNotFoundError | TimerAlreadyRunningError>
  >;
  readonly stopTimer: (
    input: unknown
  ) => Effect.Effect<TimeEntry, RuntimeError<TimeRecordNotFoundError>>;
  readonly createTimeEntry: (
    input: unknown
  ) => Effect.Effect<TimeEntry, RuntimeError<ProjectNotFoundError>>;
  readonly updateTimeEntry: (
    input: unknown
  ) => Effect.Effect<
    TimeEntry,
    RuntimeError<
      TimeEntryExpectedError | ProjectNotFoundError | TimeRecordNotFoundError
    >
  >;
  readonly deleteTimeEntry: (
    input: unknown
  ) => Effect.Effect<
    TimeEntry,
    RuntimeError<TimeEntryExpectedError | TimeRecordNotFoundError>
  >;
}

type Settlement = "Delete" | "Set" | "Start";

const validateResponse = <Accepted extends TimeRecord>(
  timeRecord: Accepted,
  timeRecordId: TimeRecord["id"],
  scope: TimeRecordScope
) => {
  const mismatch = (cause: unknown) =>
    new TimeTrackingTransportError({
      cause: {
        message:
          "Time Record response does not match the submitted command scope or lifecycle",
        cause,
      },
    });

  return timeRecord.id === timeRecordId &&
    timeRecord.workspaceId === scope.workspaceId &&
    timeRecord.workspaceMemberId === scope.workspaceMemberId
    ? Effect.succeed(timeRecord)
    : Effect.fail(mismatch("Response identity or ownership mismatch"));
};

export class TimeTrackingClient extends Context.Service<
  TimeTrackingClient,
  TimeTrackingClientShape
>()("@recount/runtime-client/TimeTrackingClientRuntime") {
  static readonly layer = (
    scope: TimeRecordScope,
    initialTimeRecords: ReadonlyArray<unknown> = []
  ) =>
    Layer.effect(
      TimeTrackingClient,
      Effect.gen(function* () {
        const transport = yield* TimeTrackingTransport;
        const decodedInitial = yield* Effect.forEach(
          initialTimeRecords,
          (item) => Schema.decodeUnknownEffect(TimeRecord)(item),
          { concurrency: 1 }
        );
        const initial = decodedInitial.filter(
          (item) =>
            item.workspaceId === scope.workspaceId &&
            item.workspaceMemberId === scope.workspaceMemberId
        );
        const state = yield* SubscriptionRef.make<State>({
          authoritative: initial,
          pending: [],
        });
        const nextPendingId = yield* Ref.make(0);
        const stateSemaphore = yield* Semaphore.make(1);
        const deliverySemaphore = yield* Semaphore.make(1);

        const settle = (
          pendingId: number,
          timeRecordId: TimeRecord["id"],
          settlement: Settlement,
          removeOnNotFound: boolean,
          exit: Exit.Exit<Result.Result<TimeRecord, unknown>, unknown>
        ) =>
          Semaphore.withPermit(
            stateSemaphore,
            SubscriptionRef.update(state, (current) => ({
              ...current,
              authoritative: Exit.isSuccess(exit)
                ? Result.match(exit.value, {
                    onFailure: (error) =>
                      removeOnNotFound &&
                      Schema.is(TimeRecordNotFoundError)(error)
                        ? removeTimeRecord(current.authoritative, timeRecordId)
                        : current.authoritative,
                    onSuccess: (accepted) => {
                      if (settlement === "Delete") {
                        return removeTimeRecord(
                          current.authoritative,
                          timeRecordId
                        );
                      }
                      const authoritative =
                        settlement === "Start"
                          ? current.authoritative.filter(
                              (item) => !isTimer(item)
                            )
                          : current.authoritative;
                      return setTimeRecord(authoritative, accepted);
                    },
                  })
                : current.authoritative,
              pending: current.pending.filter(
                (write) => write.id !== pendingId
              ),
            }))
          );

        const submit = <Accepted extends TimeRecord, E>(
          operation: MaterializedCommand,
          timeRecordId: TimeRecord["id"],
          settlement: Settlement,
          removeOnNotFound: boolean,
          delivery: Effect.Effect<Accepted, E | TimeTrackingTransportError>
        ): Effect.Effect<Accepted, RuntimeError<E>> =>
          Effect.gen(function* () {
            const pendingId = yield* Ref.getAndUpdate(
              nextPendingId,
              (current) => current + 1
            );
            const isSettled = yield* Ref.make(false);
            const settleOnce = <Failure, Defect>(
              exit: Exit.Exit<Result.Result<TimeRecord, Failure>, Defect>
            ) =>
              Ref.getAndSet(isSettled, true).pipe(
                Effect.flatMap((alreadySettled) =>
                  alreadySettled
                    ? Effect.void
                    : settle(
                        pendingId,
                        timeRecordId,
                        settlement,
                        removeOnNotFound,
                        exit
                      )
                )
              );
            yield* Semaphore.withPermit(
              stateSemaphore,
              SubscriptionRef.update(state, (current) => ({
                ...current,
                pending: [...current.pending, { id: pendingId, operation }],
              }))
            );

            const result = yield* Semaphore.withPermit(
              deliverySemaphore,
              delivery.pipe(Effect.result).pipe(Effect.onExit(settleOnce))
            ).pipe(Effect.onExit(settleOnce));

            return yield* Result.match(result, {
              onFailure: Effect.fail,
              onSuccess: Effect.succeed,
            });
          });

        const timeRecords = SubscriptionRef.get(state).pipe(
          Effect.flatMap((current) => timeRecordState(scope, current))
        );
        const timeRecordChanges = SubscriptionRef.changes(state).pipe(
          Stream.mapEffect((current) => timeRecordState(scope, current))
        );
        const validateTimer = (timeRecordId: TimeRecord["id"]) =>
          Effect.flatMap((response: unknown) =>
            Schema.decodeUnknownEffect(Timer)(response).pipe(
              Effect.mapError(
                (cause) =>
                  new TimeTrackingTransportError({
                    cause: {
                      message: "Invalid Timer response",
                      cause,
                    },
                  })
              ),
              Effect.flatMap((accepted) =>
                validateResponse(accepted, timeRecordId, scope)
              )
            )
          );
        const validateTimeEntry = (timeRecordId: TimeRecord["id"]) =>
          Effect.flatMap((response: unknown) =>
            Schema.decodeUnknownEffect(TimeEntry)(response).pipe(
              Effect.mapError(
                (cause) =>
                  new TimeTrackingTransportError({
                    cause: {
                      message: "Invalid Time Entry response",
                      cause,
                    },
                  })
              ),
              Effect.flatMap((accepted) =>
                validateResponse(accepted, timeRecordId, scope)
              )
            )
          );

        return TimeTrackingClient.of({
          timeRecords,
          timeRecordChanges,
          timer: timeRecords.pipe(Effect.map(timer)),
          timerChanges: timeRecordChanges.pipe(Stream.map(timer)),
          timeEntries: timeRecords.pipe(Effect.map(timeEntries)),
          timeEntryChanges: timeRecordChanges.pipe(Stream.map(timeEntries)),
          startTimer: (input: unknown) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(StartTimerIntent)(input);
              const command = yield* materialize(
                StartTimer.Command.makeEffect(decoded)
              );
              return yield* submit(
                { _tag: "StartTimer", command },
                command.id,
                "Start",
                false,
                transport.startTimer(command).pipe(validateTimer(command.id))
              );
            }),
          stopTimer: (input: unknown) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(StopTimerIntent)(input);
              const command = yield* materialize(
                StopTimer.Command.makeEffect(decoded)
              );
              return yield* submit(
                { _tag: "StopTimer", command },
                command.timeRecordId,
                "Set",
                true,
                transport
                  .stopTimer(command)
                  .pipe(validateTimeEntry(command.timeRecordId))
              );
            }),
          createTimeEntry: (input: unknown) =>
            Effect.gen(function* () {
              const decoded = yield* Schema.decodeUnknownEffect(
                CreateTimeEntryIntent
              )(input);
              const command = yield* materialize(
                CreateTimeEntry.Command.makeEffect(decoded)
              );
              yield* createTimeEntry(scope, command);
              return yield* submit(
                { _tag: "CreateTimeEntry", command },
                command.id,
                "Set",
                false,
                transport
                  .createTimeEntry(command)
                  .pipe(validateTimeEntry(command.id))
              );
            }),
          updateTimeEntry: (input: unknown) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                UpdateTimeEntry.Command
              )(input);
              return yield* submit(
                { _tag: "UpdateTimeEntry", command },
                command.timeRecordId,
                "Set",
                true,
                transport
                  .updateTimeEntry(command)
                  .pipe(validateTimeEntry(command.timeRecordId))
              );
            }),
          deleteTimeEntry: (input: unknown) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                DeleteTimeEntry.Command
              )(input);
              return yield* submit(
                { _tag: "DeleteTimeEntry", command },
                command.timeRecordId,
                "Delete",
                true,
                transport
                  .deleteTimeEntry(command)
                  .pipe(validateTimeEntry(command.timeRecordId))
              );
            }),
        });
      })
    );
}
