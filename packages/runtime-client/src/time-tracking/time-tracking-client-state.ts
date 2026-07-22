import { RepositoryError } from "@recount/core";
import {
  TimeEntry,
  TimeTrackingRepository,
  Timer,
  TimerAlreadyRunningError,
  TimeRecordAlreadyExistsError,
  TimeRecordNotFoundError,
} from "@recount/time-tracking";
import type {
  TimeEntryUpdate,
  TimeRecord,
  TimeRecordScope,
} from "@recount/time-tracking";
import { Effect, Option, Result, SubscriptionRef } from "effect";

export type PendingWrite =
  | {
      readonly _tag: "InsertTimer";
      readonly id: number;
      readonly timer: Timer;
    }
  | {
      readonly _tag: "InsertTimeEntry";
      readonly id: number;
      readonly timeEntry: TimeEntry;
    }
  | {
      readonly _tag: "StopTimer";
      readonly id: number;
      readonly timeRecordId: TimeRecord["id"];
      readonly stoppedAt: TimeEntry["stoppedAt"];
    }
  | {
      readonly _tag: "UpdateTimeEntry";
      readonly id: number;
      readonly timeRecordId: TimeRecord["id"];
      readonly patch: typeof TimeEntryUpdate.Type;
    }
  | {
      readonly _tag: "DeleteTimeEntry";
      readonly id: number;
      readonly timeRecordId: TimeRecord["id"];
    };

export interface State {
  readonly authoritative: ReadonlyArray<TimeRecord>;
  readonly pending: ReadonlyArray<PendingWrite>;
}

const projectionCache = new WeakMap<State, ReadonlyArray<TimeRecord>>();

export const findTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord>,
  timeRecordId: TimeRecord["id"]
) => Option.fromNullishOr(timeRecords.find((item) => item.id === timeRecordId));

export const removeTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord>,
  timeRecordId: TimeRecord["id"]
): ReadonlyArray<TimeRecord> =>
  timeRecords.filter((item) => item.id !== timeRecordId);

export const setTimeRecord = (
  timeRecords: ReadonlyArray<TimeRecord>,
  accepted: TimeRecord
): ReadonlyArray<TimeRecord> =>
  timeRecords.some((item) => item.id === accepted.id)
    ? timeRecords.map((item) => (item.id === accepted.id ? accepted : item))
    : [...timeRecords, accepted];

const applyPendingWrite = (
  timeRecords: ReadonlyArray<TimeRecord>,
  write: PendingWrite
): ReadonlyArray<TimeRecord> => {
  if (write._tag === "InsertTimer") {
    if (timeRecords.some((item) => item.id === write.timer.id)) {
      return timeRecords;
    }
    if (
      timeRecords.some(
        (item) =>
          Timer.is(item) &&
          item.workspaceId === write.timer.workspaceId &&
          item.workspaceMemberId === write.timer.workspaceMemberId
      )
    ) {
      return timeRecords;
    }
    return setTimeRecord(timeRecords, write.timer);
  }

  if (write._tag === "InsertTimeEntry") {
    return timeRecords.some((item) => item.id === write.timeEntry.id)
      ? timeRecords
      : setTimeRecord(timeRecords, write.timeEntry);
  }

  if (write._tag === "StopTimer") {
    return timeRecords.map((item) => {
      if (item.id !== write.timeRecordId || !Timer.is(item)) {
        return item;
      }
      return Timer.stop(item, write.stoppedAt).pipe(
        Result.getSuccess,
        Option.getOrElse(() => item)
      );
    });
  }

  if (write._tag === "UpdateTimeEntry") {
    return timeRecords.map((item) => {
      if (item.id !== write.timeRecordId || !TimeEntry.is(item)) {
        return item;
      }
      return TimeEntry.update(item, write.patch).pipe(
        Result.getSuccess,
        Option.getOrElse(() => item)
      );
    });
  }

  return timeRecords.filter(
    (item) => item.id !== write.timeRecordId || !TimeEntry.is(item)
  );
};

export const timeRecordState = (state: State): ReadonlyArray<TimeRecord> => {
  const cached = projectionCache.get(state);
  if (cached !== undefined) {
    return cached;
  }
  let timeRecords = state.authoritative;
  for (const write of state.pending) {
    timeRecords = applyPendingWrite(timeRecords, write);
  }
  projectionCache.set(state, timeRecords);
  return timeRecords;
};

export const makeTimeTrackingRepository = (
  state: SubscriptionRef.SubscriptionRef<State>,
  pendingId: number
): TimeTrackingRepository["Service"] => {
  const timeRecords = SubscriptionRef.get(state).pipe(
    Effect.map(timeRecordState)
  );
  const appendPending = (write: PendingWrite) =>
    SubscriptionRef.update(state, (current) => ({
      ...current,
      pending: [...current.pending, write],
    }));
  const currentTimeRecord = (timeRecordId: TimeRecord["id"]) =>
    timeRecords.pipe(
      Effect.map((current) => findTimeRecord(current, timeRecordId))
    );

  const get: TimeTrackingRepository["Service"]["get"] = ({
    scope,
    timeRecordId,
  }) =>
    currentTimeRecord(timeRecordId).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () =>
            Effect.fail(new TimeRecordNotFoundError({ timeRecordId })),
          onSome: (item) =>
            item.workspaceId === scope.workspaceId &&
            item.workspaceMemberId === scope.workspaceMemberId
              ? Effect.succeed(item)
              : Effect.fail(new TimeRecordNotFoundError({ timeRecordId })),
        })
      )
    );

  const findTimer: TimeTrackingRepository["Service"]["findTimer"] = ({
    scope,
  }) =>
    timeRecords.pipe(
      Effect.map((current) =>
        Option.fromNullishOr(
          current.find(
            (item): item is Timer =>
              item.workspaceId === scope.workspaceId &&
              item.workspaceMemberId === scope.workspaceMemberId &&
              Timer.is(item)
          )
        )
      )
    );
  const validateInsert = (scope: TimeRecordScope, inserted: TimeRecord) =>
    Effect.gen(function* () {
      if (
        inserted.workspaceId !== scope.workspaceId ||
        inserted.workspaceMemberId !== scope.workspaceMemberId
      ) {
        return yield* Effect.fail(
          new RepositoryError({
            cause:
              "Time Record does not belong to the current Workspace and Workspace Member",
          })
        );
      }
      if (Option.isSome(yield* currentTimeRecord(inserted.id))) {
        return yield* Effect.fail(
          new TimeRecordAlreadyExistsError({ timeRecordId: inserted.id })
        );
      }
      return yield* Effect.void;
    });
  const insert = <A extends TimeRecord>(params: {
    readonly scope: TimeRecordScope;
    readonly timeRecord: A;
    readonly write: PendingWrite;
  }) =>
    Effect.gen(function* () {
      const { scope, timeRecord: inserted, write } = params;
      yield* validateInsert(scope, inserted);
      yield* appendPending(write);
      return inserted;
    });

  return TimeTrackingRepository.of({
    deleteTimeEntry: ({ scope, timeRecordId }) =>
      Effect.gen(function* () {
        const current = yield* get({ scope, timeRecordId });
        if (Timer.is(current)) {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Expected a Time Entry" })
          );
        }
        yield* appendPending({
          _tag: "DeleteTimeEntry",
          id: pendingId,
          timeRecordId,
        });
        return current;
      }),
    findTimer,
    get,
    insertTimer: ({ scope, timer: inserted }) =>
      Effect.gen(function* () {
        yield* validateInsert(scope, inserted);
        const running = yield* findTimer({ scope });
        if (Option.isSome(running)) {
          return yield* Effect.fail(
            new TimerAlreadyRunningError({
              workspaceMemberId: scope.workspaceMemberId,
              runningTimeRecordId: running.value.id,
            })
          );
        }
        yield* appendPending({
          _tag: "InsertTimer",
          id: pendingId,
          timer: inserted,
        });
        return inserted;
      }),
    insertTimeEntry: ({ scope, timeEntry: inserted }) =>
      insert({
        scope,
        timeRecord: inserted,
        write: { _tag: "InsertTimeEntry", id: pendingId, timeEntry: inserted },
      }),
    stopTimer: ({ scope, timeEntry }) =>
      Effect.gen(function* () {
        const { id: timeRecordId, stoppedAt } = timeEntry;
        const current = yield* get({ scope, timeRecordId });
        if (TimeEntry.is(current)) {
          return current;
        }
        yield* appendPending({
          _tag: "StopTimer",
          id: pendingId,
          timeRecordId,
          stoppedAt,
        });
        const stopped = yield* get({ scope, timeRecordId });
        if (Timer.is(stopped)) {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Timer stop was not projected" })
          );
        }
        return stopped;
      }),
    updateTimeEntry: ({ scope, timeRecordId, patch }) =>
      Effect.gen(function* () {
        const current = yield* get({ scope, timeRecordId });
        if (Timer.is(current)) {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Expected a Time Entry" })
          );
        }
        yield* appendPending({
          _tag: "UpdateTimeEntry",
          id: pendingId,
          timeRecordId,
          patch,
        });
        return yield* Effect.fromResult(TimeEntry.update(current, patch)).pipe(
          Effect.orDie
        );
      }),
  });
};

export const timer = (timeRecords: ReadonlyArray<TimeRecord>) =>
  Option.fromNullishOr(timeRecords.find(Timer.is));

export const timeEntries = (timeRecords: ReadonlyArray<TimeRecord>) =>
  timeRecords.filter(TimeEntry.is);
