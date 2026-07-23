import { RepositoryError } from "@recount/core";
import type {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  UpdateTimeEntry,
  Timer,
} from "@recount/time-tracking";
import {
  TimeRecord,
  TimeRecordNotFoundError,
  TimeTrackingCommands,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { Effect, Layer, Option, Ref } from "effect";

export type MaterializedCommand =
  | {
      readonly _tag: "StartTimer";
      readonly command: typeof StartTimer.Command.Type;
    }
  | {
      readonly _tag: "StopTimer";
      readonly command: typeof StopTimer.Command.Type;
    }
  | {
      readonly _tag: "CreateTimeEntry";
      readonly command: typeof CreateTimeEntry.Command.Type;
    }
  | {
      readonly _tag: "UpdateTimeEntry";
      readonly command: typeof UpdateTimeEntry.Command.Type;
    }
  | {
      readonly _tag: "DeleteTimeEntry";
      readonly command: typeof DeleteTimeEntry.Command.Type;
    };

export interface PendingCommand {
  readonly id: number;
  readonly operation: MaterializedCommand;
}

export interface State {
  readonly authoritative: ReadonlyArray<TimeRecord.Type>;
  readonly pending: ReadonlyArray<PendingCommand>;
}

export const findTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord.Type>,
  timeRecordId: TimeRecord.Type["id"]
) => Option.fromNullishOr(timeRecords.find((item) => item.id === timeRecordId));

export const removeTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord.Type>,
  timeRecordId: TimeRecord.Type["id"]
): ReadonlyArray<TimeRecord.Type> =>
  timeRecords.filter((item) => item.id !== timeRecordId);

export const setTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord.Type>,
  accepted: TimeRecord.Type
): ReadonlyArray<TimeRecord.Type> =>
  timeRecords.some((item) => item.id === accepted.id)
    ? timeRecords.map((item) => (item.id === accepted.id ? accepted : item))
    : [...timeRecords, accepted];

const validateOwnership = (
  scope: TimeRecord.Scope,
  timeRecord: TimeRecord.Type
) =>
  timeRecord.workspaceId === scope.workspaceId &&
  timeRecord.workspaceMemberId === scope.workspaceMemberId
    ? Effect.void
    : Effect.fail(
        new RepositoryError({
          cause:
            "Time Record does not belong to the current Workspace and Workspace Member",
        })
      );

export const makeTimeTrackingRepository = (
  initial: ReadonlyArray<TimeRecord.Type>
) =>
  Effect.gen(function* () {
    const state = yield* Ref.make(initial);
    const get: TimeTrackingRepository["Service"]["get"] = ({
      scope,
      timeRecordId,
    }) =>
      Ref.get(state).pipe(
        Effect.map((current) => findTimeRecord(current, timeRecordId)),
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.fail(new TimeRecordNotFoundError({ timeRecordId })),
            onSome: (timeRecord) =>
              timeRecord.workspaceId === scope.workspaceId &&
              timeRecord.workspaceMemberId === scope.workspaceMemberId
                ? Effect.succeed(timeRecord)
                : Effect.fail(new TimeRecordNotFoundError({ timeRecordId })),
          })
        )
      );

    const repository = TimeTrackingRepository.of({
      delete: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          yield* validateOwnership(scope, timeRecord);
          const persisted = yield* get({
            scope,
            timeRecordId: timeRecord.id,
          });
          yield* Ref.update(state, (current) =>
            removeTimeRecord(current, timeRecord.id)
          );
          return persisted;
        }),
      findTimer: ({ scope }) =>
        Ref.get(state).pipe(
          Effect.map((current) =>
            Option.fromNullishOr(
              current.find(
                (item): item is Timer.Type =>
                  item.workspaceId === scope.workspaceId &&
                  item.workspaceMemberId === scope.workspaceMemberId &&
                  TimeRecord.isTimer(item)
              )
            )
          )
        ),
      get,
      insert: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          yield* validateOwnership(scope, timeRecord);
          if (
            Option.isSome(findTimeRecord(yield* Ref.get(state), timeRecord.id))
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record already exists" })
            );
          }
          yield* Ref.update(state, (current) => [...current, timeRecord]);
          return timeRecord;
        }),
      update: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          yield* validateOwnership(scope, timeRecord);
          yield* get({ scope, timeRecordId: timeRecord.id });
          yield* Ref.update(state, (current) =>
            setTimeRecord(current, timeRecord)
          );
          return timeRecord;
        }),
    });

    return {
      repository,
      timeRecords: Ref.get(state),
    } as const;
  });

const executeCommand = (
  commands: TimeTrackingCommands["Service"],
  scope: TimeRecord.Scope,
  operation: MaterializedCommand
): Effect.Effect<TimeRecord.Type, unknown> =>
  Effect.gen(function* () {
    switch (operation._tag) {
      case "StartTimer": {
        return yield* commands.startTimer({
          scope,
          command: operation.command,
        });
      }
      case "StopTimer": {
        return yield* commands.stopTimer({ scope, command: operation.command });
      }
      case "CreateTimeEntry": {
        return yield* commands.createTimeEntry({
          scope,
          command: operation.command,
        });
      }
      case "UpdateTimeEntry": {
        return yield* commands.updateTimeEntry({
          scope,
          command: operation.command,
        });
      }
      case "DeleteTimeEntry": {
        return yield* commands.deleteTimeEntry({
          scope,
          command: operation.command,
        });
      }
      default: {
        return yield* Effect.die("Unknown Time Tracking command");
      }
    }
  });

export const timeRecordState = (
  scope: TimeRecord.Scope,
  state: State
): Effect.Effect<ReadonlyArray<TimeRecord.Type>> =>
  Effect.gen(function* () {
    const projection = yield* makeTimeTrackingRepository(state.authoritative);
    const commands = yield* TimeTrackingCommands.pipe(
      Effect.provide(
        TimeTrackingCommands.layer.pipe(
          Layer.provide(
            Layer.succeed(TimeTrackingRepository, projection.repository)
          )
        )
      )
    );

    for (const pending of state.pending) {
      yield* executeCommand(commands, scope, pending.operation).pipe(
        Effect.result
      );
    }

    return yield* projection.timeRecords;
  });

export const timer = (timeRecords: ReadonlyArray<TimeRecord.Type>) =>
  Option.fromNullishOr(timeRecords.find(TimeRecord.isTimer));

export const timeEntries = (timeRecords: ReadonlyArray<TimeRecord.Type>) =>
  timeRecords.filter(TimeRecord.isTimeEntry);
