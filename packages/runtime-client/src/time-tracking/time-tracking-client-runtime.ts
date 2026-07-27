import { ProjectAssignments } from "@recount/project";
import type { ProjectNotFoundError } from "@recount/project";
import type {
  TimeEntryExpectedError,
  TimerAlreadyRunningError,
} from "@recount/time-tracking";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeEntry,
  TimeRecord,
  TimeRecordNotFoundError,
  UpdateTimeEntry,
  Timer,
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

import {
  removeTimeRecord,
  setTimeRecord,
  timeEntries,
  timer,
  timeRecordState,
} from "./time-tracking-client-state";
import type { MaterializedCommand, State } from "./time-tracking-client-state";

export class TimeTrackingTransportError extends Schema.TaggedErrorClass<TimeTrackingTransportError>()(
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
  readonly timeRecords: Effect.Effect<ReadonlyArray<TimeRecord.Type>>;
  readonly timeRecordChanges: Stream.Stream<ReadonlyArray<TimeRecord.Type>>;
  readonly timer: Effect.Effect<Option.Option<Timer.Type>>;
  readonly timerChanges: Stream.Stream<Option.Option<Timer.Type>>;
  readonly timeEntries: Effect.Effect<ReadonlyArray<TimeEntry.Type>>;
  readonly timeEntryChanges: Stream.Stream<ReadonlyArray<TimeEntry.Type>>;
  readonly startTimer: (
    input: unknown
  ) => Effect.Effect<
    Timer.Type,
    RuntimeError<ProjectNotFoundError | TimerAlreadyRunningError>
  >;
  readonly stopTimer: (
    input: unknown
  ) => Effect.Effect<TimeEntry.Type, RuntimeError<TimeRecordNotFoundError>>;
  readonly createTimeEntry: (
    input: unknown
  ) => Effect.Effect<TimeEntry.Type, RuntimeError<ProjectNotFoundError>>;
  readonly updateTimeEntry: (
    input: unknown
  ) => Effect.Effect<
    TimeEntry.Type,
    RuntimeError<
      TimeEntryExpectedError | ProjectNotFoundError | TimeRecordNotFoundError
    >
  >;
  readonly deleteTimeEntry: (
    input: unknown
  ) => Effect.Effect<
    TimeEntry.Type,
    RuntimeError<TimeEntryExpectedError | TimeRecordNotFoundError>
  >;
}

type Settlement = "Delete" | "Set" | "Start";

const validateResponse = <Accepted extends TimeRecord.Type>(
  timeRecord: Accepted,
  timeRecordId: TimeRecord.Type["id"],
  scope: TimeRecord.Scope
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
    scope: TimeRecord.Scope,
    initialTimeRecords: ReadonlyArray<unknown> = []
  ) =>
    Layer.effect(
      TimeTrackingClient,
      Effect.gen(function* () {
        const transport = yield* TimeTrackingTransport;
        const projectAssignments = yield* ProjectAssignments;
        const decodedInitial = yield* Effect.forEach(
          initialTimeRecords,
          (item) => Schema.decodeUnknownEffect(TimeRecord.Schema)(item),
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
          timeRecordId: TimeRecord.Type["id"],
          settlement: Settlement,
          removeOnNotFound: boolean,
          exit: Exit.Exit<Result.Result<TimeRecord.Type, unknown>, unknown>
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
                              (item) => !TimeRecord.isTimer(item)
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

        const submit = <Accepted extends TimeRecord.Type, E>(
          operation: MaterializedCommand,
          timeRecordId: TimeRecord.Type["id"],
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
              exit: Exit.Exit<Result.Result<TimeRecord.Type, Failure>, Defect>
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
          Effect.flatMap((current) =>
            timeRecordState(scope, current, projectAssignments)
          )
        );
        const timeRecordChanges = SubscriptionRef.changes(state).pipe(
          Stream.mapEffect((current) =>
            timeRecordState(scope, current, projectAssignments)
          )
        );
        const validateTimer = (timeRecordId: TimeRecord.Type["id"]) =>
          Effect.flatMap((response: unknown) =>
            Schema.decodeUnknownEffect(Timer.Schema)(response).pipe(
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
        const validateTimeEntry = (timeRecordId: TimeRecord.Type["id"]) =>
          Effect.flatMap((response: unknown) =>
            Schema.decodeUnknownEffect(TimeEntry.Schema)(response).pipe(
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
              const decoded = yield* Schema.decodeUnknownEffect(
                StartTimer.Input
              )(input);
              const command = yield* StartTimer.Command.makeEffect(decoded);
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
              const decoded = yield* Schema.decodeUnknownEffect(
                StopTimer.Input
              )(input);
              const command = yield* StopTimer.Command.makeEffect(decoded);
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
                CreateTimeEntry.Input
              )(input);
              const command =
                yield* CreateTimeEntry.Command.makeEffect(decoded);
              yield* TimeEntry.create(scope, command);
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
