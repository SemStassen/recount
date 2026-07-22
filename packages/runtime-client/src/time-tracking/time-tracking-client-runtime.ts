import type {
  ExpectedTimeEntryError,
  StopBeforeStartError,
  TimeEntry,
  Timer,
  TimeRecord,
  TimeRecordScope,
  TimerAlreadyRunningError,
  TimeRecordAlreadyExistsError,
} from "@recount/time-tracking";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeEntry as TimeEntrySchema,
  TimeTrackingCommands,
  TimeTrackingRepository,
  Timer as TimerSchema,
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

import {
  makeTimeTrackingRepository,
  removeTimeRecord,
  setTimeRecord,
  timeEntries,
  timer,
  timeRecordState,
} from "./time-tracking-client-state";
import type { State } from "./time-tracking-client-state";

export class TransportError extends Schema.TaggedErrorClass<TransportError>()(
  "time-tracking/TimeTrackingTransportError",
  { cause: Schema.Unknown }
) {}

export class Transport extends Context.Service<
  Transport,
  {
    readonly startTimer: (
      command: typeof StartTimer.Command.Type
    ) => Effect.Effect<
      Timer,
      TimeRecordAlreadyExistsError | TimerAlreadyRunningError | TransportError
    >;
    readonly stopTimer: (
      command: typeof StopTimer.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      StopBeforeStartError | TimeRecordNotFoundError | TransportError
    >;
    readonly createTimeEntry: (
      command: typeof CreateTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      StopBeforeStartError | TimeRecordAlreadyExistsError | TransportError
    >;
    readonly updateTimeEntry: (
      command: typeof UpdateTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      | ExpectedTimeEntryError
      | StopBeforeStartError
      | TimeRecordNotFoundError
      | TransportError
    >;
    readonly deleteTimeEntry: (
      command: typeof DeleteTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      ExpectedTimeEntryError | TimeRecordNotFoundError | TransportError
    >;
  }
>()("@recount/runtime-client/TimeTrackingTransport") {}

type RuntimeError<E> = E | Schema.SchemaError | TransportError;

export class Runtime extends Context.Service<
  Runtime,
  {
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
      RuntimeError<TimeRecordAlreadyExistsError | TimerAlreadyRunningError>
    >;
    readonly stopTimer: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<StopBeforeStartError | TimeRecordNotFoundError>
    >;
    readonly createTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<StopBeforeStartError | TimeRecordAlreadyExistsError>
    >;
    readonly updateTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<
        ExpectedTimeEntryError | StopBeforeStartError | TimeRecordNotFoundError
      >
    >;
    readonly deleteTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<ExpectedTimeEntryError | TimeRecordNotFoundError>
    >;
  }
>()("@recount/runtime-client/TimeTrackingClientRuntime") {}

type Settlement = "Delete" | "Set" | "Start";

const validateResponse = <Accepted extends TimeRecord>(
  validate: (value: Accepted) => Effect.Effect<void, unknown>,
  timeRecord: Accepted,
  timeRecordId: TimeRecord["id"],
  scope: TimeRecordScope
) => {
  const mismatch = (cause: unknown) =>
    new TransportError({
      cause: {
        message:
          "Time Record response does not match the submitted command scope or lifecycle",
        cause,
      },
    });

  return validate(timeRecord).pipe(
    Effect.mapError(mismatch),
    Effect.flatMap(() =>
      timeRecord.id === timeRecordId &&
      timeRecord.workspaceId === scope.workspaceId &&
      timeRecord.workspaceMemberId === scope.workspaceMemberId
        ? Effect.succeed(timeRecord)
        : Effect.fail(mismatch("Response identity or ownership mismatch"))
    )
  );
};

export const make = (
  scope: TimeRecordScope,
  initialTimeRecords: ReadonlyArray<TimeRecord> = []
) =>
  Effect.gen(function* () {
    const transport = yield* Transport;
    const initial = yield* Effect.forEach(
      initialTimeRecords.filter(
        (item) =>
          item.workspaceId === scope.workspaceId &&
          item.workspaceMemberId === scope.workspaceMemberId
      ),
      (timeRecord): Effect.Effect<TimeRecord, StopBeforeStartError> =>
        TimeEntrySchema.is(timeRecord)
          ? Effect.fromResult(TimeEntrySchema.create(scope, timeRecord))
          : Effect.succeed(timeRecord),
      { concurrency: 1 }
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
                  removeOnNotFound && Schema.is(TimeRecordNotFoundError)(error)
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
                          (item) => !Schema.is(TimerSchema)(item)
                        )
                      : current.authoritative;
                  return setTimeRecord(authoritative, accepted);
                },
              })
            : current.authoritative,
          pending: current.pending.filter((write) => write.id !== pendingId),
        }))
      );

    const submit = <Accepted extends TimeRecord, PredictionError, E>(
      timeRecordId: TimeRecord["id"],
      settlement: Settlement,
      removeOnNotFound: boolean,
      predict: (
        commands: TimeTrackingCommands["Service"]
      ) => Effect.Effect<Accepted, PredictionError>,
      delivery: Effect.Effect<Accepted, E | TransportError>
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
        const repository = makeTimeTrackingRepository(state, pendingId);
        const commands = yield* TimeTrackingCommands.make.pipe(
          Effect.provideService(TimeTrackingRepository, repository)
        );
        yield* Semaphore.withPermit(
          stateSemaphore,
          Effect.gen(function* () {
            const snapshot = yield* SubscriptionRef.get(state);
            yield* predict(commands).pipe(
              Effect.onExit((exit) =>
                Exit.isFailure(exit)
                  ? SubscriptionRef.set(state, snapshot)
                  : Effect.void
              ),
              Effect.result
            );
          })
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
      Effect.map(timeRecordState)
    );
    const timeRecordChanges = SubscriptionRef.changes(state).pipe(
      Stream.map(timeRecordState)
    );
    const validateTimer = (timeRecordId: TimeRecord["id"]) =>
      Effect.flatMap((accepted: Timer) =>
        validateResponse(
          (value) =>
            Schema.encodeEffect(TimerSchema)(value).pipe(Effect.asVoid),
          accepted,
          timeRecordId,
          scope
        )
      );
    const validateTimeEntry = (timeRecordId: TimeRecord["id"]) =>
      Effect.flatMap((accepted: TimeEntry) =>
        validateResponse(
          (timeEntry) =>
            Schema.encodeEffect(TimeEntrySchema)(timeEntry).pipe(
              Effect.flatMap(() =>
                Effect.fromResult(
                  TimeEntrySchema.create(
                    {
                      workspaceId: timeEntry.workspaceId,
                      workspaceMemberId: timeEntry.workspaceMemberId,
                    },
                    timeEntry
                  )
                )
              ),
              Effect.asVoid
            ),
          accepted,
          timeRecordId,
          scope
        )
      );

    return Runtime.of({
      timeRecords,
      timeRecordChanges,
      timer: timeRecords.pipe(Effect.map(timer)),
      timerChanges: timeRecordChanges.pipe(Stream.map(timer)),
      timeEntries: timeRecords.pipe(Effect.map(timeEntries)),
      timeEntryChanges: timeRecordChanges.pipe(Stream.map(timeEntries)),
      startTimer: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(StartTimer.Input)(
            input
          );
          const command = yield* StartTimer.Command.makeEffect(decoded);
          return yield* submit(
            command.id,
            "Start",
            false,
            (commands) => commands.start({ scope, command }),
            transport.startTimer(command).pipe(validateTimer(command.id))
          );
        }),
      stopTimer: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(StopTimer.Input)(
            input
          );
          const command = yield* StopTimer.Command.makeEffect(decoded);
          return yield* submit(
            command.timeRecordId,
            "Set",
            true,
            (commands) => commands.stop({ scope, command }),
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
          const command = yield* CreateTimeEntry.Command.makeEffect(decoded);
          yield* Effect.fromResult(TimeEntrySchema.create(scope, command));
          return yield* submit(
            command.id,
            "Set",
            false,
            (commands) => commands.create({ scope, command }),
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
            command.timeRecordId,
            "Set",
            true,
            (commands) => commands.update({ scope, command }),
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
            command.timeRecordId,
            "Delete",
            true,
            (commands) => commands.delete({ scope, command }),
            transport
              .deleteTimeEntry(command)
              .pipe(validateTimeEntry(command.timeRecordId))
          );
        }),
    });
  });

export const layer = (
  scope: TimeRecordScope,
  initialTimeRecords: ReadonlyArray<TimeRecord> = []
) => Layer.effect(Runtime, make(scope, initialTimeRecords));
