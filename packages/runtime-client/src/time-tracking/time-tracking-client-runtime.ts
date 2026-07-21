import type {
  ExpectedTimeEntryError,
  StopBeforeStartError,
  TimeEntry,
  Timer,
  TrackedTime,
  TrackedTimeScope,
  TimerAlreadyRunningError,
  TrackedTimeAlreadyExistsError,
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
  TrackedTimeNotFoundError,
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
  removeTrackedTime,
  setTrackedTime,
  timeEntries,
  timer,
  trackedTimeState,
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
      TrackedTimeAlreadyExistsError | TimerAlreadyRunningError | TransportError
    >;
    readonly stopTimer: (
      command: typeof StopTimer.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      StopBeforeStartError | TrackedTimeNotFoundError | TransportError
    >;
    readonly createTimeEntry: (
      command: typeof CreateTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      StopBeforeStartError | TrackedTimeAlreadyExistsError | TransportError
    >;
    readonly updateTimeEntry: (
      command: typeof UpdateTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      | ExpectedTimeEntryError
      | StopBeforeStartError
      | TrackedTimeNotFoundError
      | TransportError
    >;
    readonly deleteTimeEntry: (
      command: typeof DeleteTimeEntry.Command.Type
    ) => Effect.Effect<
      TimeEntry,
      ExpectedTimeEntryError | TrackedTimeNotFoundError | TransportError
    >;
  }
>()("@recount/runtime-client/TimeTrackingTransport") {}

type RuntimeError<E> = E | Schema.SchemaError | TransportError;

export class Runtime extends Context.Service<
  Runtime,
  {
    readonly allTrackedTime: Effect.Effect<ReadonlyArray<TrackedTime>>;
    readonly allChanges: Stream.Stream<ReadonlyArray<TrackedTime>>;
    readonly timer: Effect.Effect<Option.Option<Timer>>;
    readonly timerChanges: Stream.Stream<Option.Option<Timer>>;
    readonly timeEntries: Effect.Effect<ReadonlyArray<TimeEntry>>;
    readonly timeEntryChanges: Stream.Stream<ReadonlyArray<TimeEntry>>;
    readonly startTimer: (
      input: unknown
    ) => Effect.Effect<
      Timer,
      RuntimeError<TrackedTimeAlreadyExistsError | TimerAlreadyRunningError>
    >;
    readonly stopTimer: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<StopBeforeStartError | TrackedTimeNotFoundError>
    >;
    readonly createTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<StopBeforeStartError | TrackedTimeAlreadyExistsError>
    >;
    readonly updateTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<
        ExpectedTimeEntryError | StopBeforeStartError | TrackedTimeNotFoundError
      >
    >;
    readonly deleteTimeEntry: (
      input: unknown
    ) => Effect.Effect<
      TimeEntry,
      RuntimeError<ExpectedTimeEntryError | TrackedTimeNotFoundError>
    >;
  }
>()("@recount/runtime-client/TimeTrackingClientRuntime") {}

type Settlement = "Delete" | "Set" | "Start";

const validateResponse = <Accepted extends TrackedTime>(
  isAccepted: (value: unknown) => value is Accepted,
  trackedTime: Accepted,
  trackedTimeId: TrackedTime["id"],
  scope: TrackedTimeScope
) =>
  isAccepted(trackedTime) &&
  trackedTime.id === trackedTimeId &&
  trackedTime.workspaceId === scope.workspaceId &&
  trackedTime.workspaceMemberId === scope.workspaceMemberId
    ? Effect.succeed(trackedTime)
    : Effect.fail(
        new TransportError({
          cause:
            "Tracked Time response does not match the submitted command scope or lifecycle",
        })
      );

export const make = (
  scope: TrackedTimeScope,
  initialTrackedTime: ReadonlyArray<TrackedTime> = []
) =>
  Effect.gen(function* () {
    const transport = yield* Transport;
    const state = yield* SubscriptionRef.make<State>({
      authoritative: initialTrackedTime.filter(
        (item) =>
          item.workspaceId === scope.workspaceId &&
          item.workspaceMemberId === scope.workspaceMemberId
      ),
      pending: [],
    });
    const nextPendingId = yield* Ref.make(0);
    const stateSemaphore = yield* Semaphore.make(1);
    const deliverySemaphore = yield* Semaphore.make(1);

    const settle = (
      pendingId: number,
      trackedTimeId: TrackedTime["id"],
      settlement: Settlement,
      removeOnNotFound: boolean,
      exit: Exit.Exit<Result.Result<TrackedTime, unknown>, unknown>
    ) =>
      Semaphore.withPermit(
        stateSemaphore,
        SubscriptionRef.update(state, (current) => ({
          ...current,
          authoritative: Exit.isSuccess(exit)
            ? Result.match(exit.value, {
                onFailure: (error) =>
                  removeOnNotFound && Schema.is(TrackedTimeNotFoundError)(error)
                    ? removeTrackedTime(current.authoritative, trackedTimeId)
                    : current.authoritative,
                onSuccess: (accepted) => {
                  if (settlement === "Delete") {
                    return removeTrackedTime(
                      current.authoritative,
                      trackedTimeId
                    );
                  }
                  const authoritative =
                    settlement === "Start"
                      ? current.authoritative.filter(
                          (item) => item._tag !== "Timer"
                        )
                      : current.authoritative;
                  return setTrackedTime(authoritative, accepted);
                },
              })
            : current.authoritative,
          pending: current.pending.filter((write) => write.id !== pendingId),
        }))
      );

    const submit = <Accepted extends TrackedTime, PredictionError, E>(
      trackedTimeId: TrackedTime["id"],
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
          exit: Exit.Exit<Result.Result<TrackedTime, Failure>, Defect>
        ) =>
          Ref.getAndSet(isSettled, true).pipe(
            Effect.flatMap((alreadySettled) =>
              alreadySettled
                ? Effect.void
                : settle(
                    pendingId,
                    trackedTimeId,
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

    const allTrackedTime = SubscriptionRef.get(state).pipe(
      Effect.map(trackedTimeState)
    );
    const allChanges = SubscriptionRef.changes(state).pipe(
      Stream.map(trackedTimeState)
    );
    const validateTimer = (trackedTimeId: TrackedTime["id"]) =>
      Effect.flatMap((accepted: Timer) =>
        validateResponse(Schema.is(TimerSchema), accepted, trackedTimeId, scope)
      );
    const validateTimeEntry = (trackedTimeId: TrackedTime["id"]) =>
      Effect.flatMap((accepted: TimeEntry) =>
        validateResponse(
          Schema.is(TimeEntrySchema.schema),
          accepted,
          trackedTimeId,
          scope
        )
      );

    return Runtime.of({
      allTrackedTime,
      allChanges,
      timer: allTrackedTime.pipe(Effect.map(timer)),
      timerChanges: allChanges.pipe(Stream.map(timer)),
      timeEntries: allTrackedTime.pipe(Effect.map(timeEntries)),
      timeEntryChanges: allChanges.pipe(Stream.map(timeEntries)),
      startTimer: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(StartTimer.Input)(
            input
          );
          const command = yield* StartTimer.Command.makeEffect(decoded);
          return yield* submit(
            command.trackedTimeId,
            "Start",
            false,
            (commands) => commands.start({ scope, command }),
            transport
              .startTimer(command)
              .pipe(validateTimer(command.trackedTimeId))
          );
        }),
      stopTimer: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(StopTimer.Input)(
            input
          );
          const command = yield* StopTimer.Command.makeEffect(decoded);
          return yield* submit(
            command.trackedTimeId,
            "Set",
            true,
            (commands) => commands.stop({ scope, command }),
            transport
              .stopTimer(command)
              .pipe(validateTimeEntry(command.trackedTimeId))
          );
        }),
      createTimeEntry: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(
            CreateTimeEntry.Input
          )(input);
          const command = yield* CreateTimeEntry.Command.makeEffect(decoded);
          yield* TimeEntrySchema.create({
            id: command.trackedTimeId,
            workspaceId: scope.workspaceId,
            workspaceMemberId: scope.workspaceMemberId,
            projectId: command.projectId,
            startedAt: command.startedAt,
            stoppedAt: command.stoppedAt,
          });
          return yield* submit(
            command.trackedTimeId,
            "Set",
            false,
            (commands) => commands.create({ scope, command }),
            transport
              .createTimeEntry(command)
              .pipe(validateTimeEntry(command.trackedTimeId))
          );
        }),
      updateTimeEntry: (input: unknown) =>
        Effect.gen(function* () {
          const command = yield* Schema.decodeUnknownEffect(
            UpdateTimeEntry.Command
          )(input);
          return yield* submit(
            command.trackedTimeId,
            "Set",
            true,
            (commands) => commands.update({ scope, command }),
            transport
              .updateTimeEntry(command)
              .pipe(validateTimeEntry(command.trackedTimeId))
          );
        }),
      deleteTimeEntry: (input: unknown) =>
        Effect.gen(function* () {
          const command = yield* Schema.decodeUnknownEffect(
            DeleteTimeEntry.Command
          )(input);
          return yield* submit(
            command.trackedTimeId,
            "Delete",
            true,
            (commands) => commands.delete({ scope, command }),
            transport
              .deleteTimeEntry(command)
              .pipe(validateTimeEntry(command.trackedTimeId))
          );
        }),
    });
  });

export const layer = (
  scope: TrackedTimeScope,
  initialTrackedTime: ReadonlyArray<TrackedTime> = []
) => Layer.effect(Runtime, make(scope, initialTrackedTime));
