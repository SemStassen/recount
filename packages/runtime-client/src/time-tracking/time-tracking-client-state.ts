import { RepositoryError } from "@recount/core";
import {
  TimeEntry,
  TimeTrackingRepository,
  TimerAlreadyRunningError,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
} from "@recount/time-tracking";
import type {
  Timer,
  TrackedTime,
  TrackedTimeScope,
} from "@recount/time-tracking";
import { Effect, Option, SubscriptionRef } from "effect";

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
      readonly _tag: "CompleteTimer";
      readonly id: number;
      readonly trackedTimeId: TrackedTime["id"];
      readonly stoppedAt: TimeEntry["stoppedAt"];
    }
  | {
      readonly _tag: "UpdateTimeEntry";
      readonly id: number;
      readonly trackedTimeId: TrackedTime["id"];
      readonly patch: typeof TimeEntry.patch.Type;
    }
  | {
      readonly _tag: "DeleteTimeEntry";
      readonly id: number;
      readonly trackedTimeId: TrackedTime["id"];
    };

export interface State {
  readonly authoritative: ReadonlyArray<TrackedTime>;
  readonly pending: ReadonlyArray<PendingWrite>;
}

const projectionCache = new WeakMap<State, ReadonlyArray<TrackedTime>>();

export const findTrackedTime = (
  trackedTime: ReadonlyArray<TrackedTime>,
  trackedTimeId: TrackedTime["id"]
) =>
  Option.fromNullishOr(trackedTime.find((item) => item.id === trackedTimeId));

export const removeTrackedTime = (
  trackedTime: ReadonlyArray<TrackedTime>,
  trackedTimeId: TrackedTime["id"]
): ReadonlyArray<TrackedTime> =>
  trackedTime.filter((item) => item.id !== trackedTimeId);

export const setTrackedTime = (
  trackedTime: ReadonlyArray<TrackedTime>,
  accepted: TrackedTime
): ReadonlyArray<TrackedTime> =>
  trackedTime.some((item) => item.id === accepted.id)
    ? trackedTime.map((item) => (item.id === accepted.id ? accepted : item))
    : [...trackedTime, accepted];

const applyPendingWrite = (
  trackedTime: ReadonlyArray<TrackedTime>,
  write: PendingWrite
): ReadonlyArray<TrackedTime> => {
  if (write._tag === "InsertTimer") {
    if (trackedTime.some((item) => item.id === write.timer.id)) {
      return trackedTime;
    }
    if (
      trackedTime.some(
        (item) =>
          item._tag === "Timer" &&
          item.workspaceId === write.timer.workspaceId &&
          item.workspaceMemberId === write.timer.workspaceMemberId
      )
    ) {
      return trackedTime;
    }
    return setTrackedTime(trackedTime, write.timer);
  }

  if (write._tag === "InsertTimeEntry") {
    return trackedTime.some((item) => item.id === write.timeEntry.id)
      ? trackedTime
      : setTrackedTime(trackedTime, write.timeEntry);
  }

  if (write._tag === "CompleteTimer") {
    return trackedTime.map((item) => {
      if (item.id !== write.trackedTimeId || item._tag !== "Timer") {
        return item;
      }
      return TimeEntry.complete(item, write.stoppedAt).pipe(
        Effect.option,
        Effect.runSync,
        Option.getOrElse(() => item)
      );
    });
  }

  if (write._tag === "UpdateTimeEntry") {
    return trackedTime.map((item) => {
      if (item.id !== write.trackedTimeId || item._tag !== "TimeEntry") {
        return item;
      }
      return TimeEntry.correct(item, write.patch).pipe(
        Effect.option,
        Effect.runSync,
        Option.getOrElse(() => item)
      );
    });
  }

  return trackedTime.filter(
    (item) => item.id !== write.trackedTimeId || item._tag !== "TimeEntry"
  );
};

export const trackedTimeState = (state: State): ReadonlyArray<TrackedTime> => {
  const cached = projectionCache.get(state);
  if (cached !== undefined) {
    return cached;
  }
  let trackedTime = state.authoritative;
  for (const write of state.pending) {
    trackedTime = applyPendingWrite(trackedTime, write);
  }
  projectionCache.set(state, trackedTime);
  return trackedTime;
};

export const makeTimeTrackingRepository = (
  state: SubscriptionRef.SubscriptionRef<State>,
  pendingId: number
): TimeTrackingRepository["Service"] => {
  const trackedTime = SubscriptionRef.get(state).pipe(
    Effect.map(trackedTimeState)
  );
  const appendPending = (write: PendingWrite) =>
    SubscriptionRef.update(state, (current) => ({
      ...current,
      pending: [...current.pending, write],
    }));
  const currentTrackedTime = (trackedTimeId: TrackedTime["id"]) =>
    trackedTime.pipe(
      Effect.map((current) => findTrackedTime(current, trackedTimeId))
    );

  const get: TimeTrackingRepository["Service"]["get"] = ({
    scope,
    trackedTimeId,
  }) =>
    currentTrackedTime(trackedTimeId).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () =>
            Effect.fail(new TrackedTimeNotFoundError({ trackedTimeId })),
          onSome: (item) =>
            item.workspaceId === scope.workspaceId &&
            item.workspaceMemberId === scope.workspaceMemberId
              ? Effect.succeed(item)
              : Effect.fail(new TrackedTimeNotFoundError({ trackedTimeId })),
        })
      )
    );

  const findRunning: TimeTrackingRepository["Service"]["findRunning"] = ({
    scope,
  }) =>
    trackedTime.pipe(
      Effect.map((current) =>
        Option.fromNullishOr(
          current.find(
            (item): item is Timer =>
              item.workspaceId === scope.workspaceId &&
              item.workspaceMemberId === scope.workspaceMemberId &&
              item._tag === "Timer"
          )
        )
      )
    );
  const validateInsert = (scope: TrackedTimeScope, inserted: TrackedTime) =>
    Effect.gen(function* () {
      if (
        inserted.workspaceId !== scope.workspaceId ||
        inserted.workspaceMemberId !== scope.workspaceMemberId
      ) {
        return yield* Effect.fail(
          new RepositoryError({
            cause:
              "Tracked Time does not belong to the current Workspace and Workspace Member",
          })
        );
      }
      if (Option.isSome(yield* currentTrackedTime(inserted.id))) {
        return yield* Effect.fail(
          new TrackedTimeAlreadyExistsError({ trackedTimeId: inserted.id })
        );
      }
      return yield* Effect.void;
    });
  const insert = <A extends TrackedTime>(params: {
    readonly scope: TrackedTimeScope;
    readonly trackedTime: A;
    readonly write: PendingWrite;
  }) =>
    Effect.gen(function* () {
      const { scope, trackedTime: inserted, write } = params;
      yield* validateInsert(scope, inserted);
      yield* appendPending(write);
      return inserted;
    });

  return TimeTrackingRepository.of({
    deleteTimeEntry: ({ scope, trackedTimeId }) =>
      Effect.gen(function* () {
        const current = yield* get({ scope, trackedTimeId });
        if (current._tag === "Timer") {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Expected a Time Entry" })
          );
        }
        yield* appendPending({
          _tag: "DeleteTimeEntry",
          id: pendingId,
          trackedTimeId,
        });
        return current;
      }),
    findRunning,
    get,
    insertTimer: ({ scope, timer: inserted }) =>
      Effect.gen(function* () {
        yield* validateInsert(scope, inserted);
        const running = yield* findRunning({ scope });
        if (Option.isSome(running)) {
          return yield* Effect.fail(
            new TimerAlreadyRunningError({
              workspaceMemberId: scope.workspaceMemberId,
              runningTrackedTimeId: running.value.id,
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
        trackedTime: inserted,
        write: { _tag: "InsertTimeEntry", id: pendingId, timeEntry: inserted },
      }),
    completeTimer: ({ scope, timeEntry }) =>
      Effect.gen(function* () {
        const { id: trackedTimeId, stoppedAt } = timeEntry;
        const current = yield* get({ scope, trackedTimeId });
        if (current._tag === "TimeEntry") {
          return current;
        }
        yield* appendPending({
          _tag: "CompleteTimer",
          id: pendingId,
          trackedTimeId,
          stoppedAt,
        });
        const completed = yield* get({ scope, trackedTimeId });
        if (completed._tag === "Timer") {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Timer completion was not projected" })
          );
        }
        return completed;
      }),
    updateTimeEntry: ({ scope, trackedTimeId, patch }) =>
      Effect.gen(function* () {
        const current = yield* get({ scope, trackedTimeId });
        if (current._tag === "Timer") {
          return yield* Effect.fail(
            new RepositoryError({ cause: "Expected a Time Entry" })
          );
        }
        yield* appendPending({
          _tag: "UpdateTimeEntry",
          id: pendingId,
          trackedTimeId,
          patch,
        });
        return yield* TimeEntry.correct(current, patch).pipe(Effect.orDie);
      }),
  });
};

export const timer = (trackedTime: ReadonlyArray<TrackedTime>) =>
  Option.fromNullishOr(trackedTime.find((item) => item._tag === "Timer"));

export const timeEntries = (trackedTime: ReadonlyArray<TrackedTime>) =>
  trackedTime.filter((item) => item._tag === "TimeEntry");
