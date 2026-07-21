import { assert, describe, it } from "@effect/vitest";
import {
  RepositoryError,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import {
  TimeEntry,
  StopBeforeStartError,
  Timer,
  TrackedTime,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
  TimerAlreadyRunningError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import {
  timeTrackingCommandsContract,
  timeTrackingRepositoryContract,
} from "@recount/time-tracking/testing";
import { DateTime, Effect, Option, Ref, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-200000000001");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-200000000002"
);
const domainTrackedTimeId = decode(TrackedTimeId)(
  "01890f47-7c00-7000-8000-200000000003"
);
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const makeTimeEntry = (input: Omit<TimeEntry, "_tag">) =>
  decode(TimeEntry.schema)({ _tag: "TimeEntry", ...input });

describe("TrackedTime domain variants", () => {
  it.effect("constructs and decodes Timer without a stoppedAt property", () =>
    Effect.gen(function* () {
      const timer = Timer.make({
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      });
      const timerHasNoStoppedAt: "stoppedAt" extends keyof Timer
        ? false
        : true = true;
      const decoded = yield* Schema.decodeUnknownEffect(TrackedTime)({
        _tag: "Timer",
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
      });

      assert.strictEqual(timer._tag, "Timer");
      assert.isTrue(timerHasNoStoppedAt);
      assert.isFalse("stoppedAt" in timer);
      assert.isFalse("stoppedAt" in decoded);
      assert.isTrue(Schema.is(Timer)(timer));
      assert.isTrue(Schema.is(TrackedTime)(timer));
      assert.isTrue(TrackedTime.isTimer(decoded));
    })
  );

  it.effect("requires a non-null stoppedAt when decoding TimeEntry", () =>
    Effect.gen(function* () {
      const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
      const timeEntry = makeTimeEntry({
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt,
      });
      const patch = TimeEntry.patch.make({ stoppedAt });
      const stoppedAtIsRequired: undefined extends TimeEntry["stoppedAt"]
        ? false
        : true = true;
      const missingStop = yield* TimeEntry.decode({
        _tag: "TimeEntry",
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      }).pipe(Effect.result);
      const nullStop = yield* TimeEntry.decode({
        _tag: "TimeEntry",
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: null,
      }).pipe(Effect.result);

      assert.strictEqual(timeEntry._tag, "TimeEntry");
      assert.isTrue(stoppedAtIsRequired);
      assert.deepStrictEqual(timeEntry.stoppedAt, stoppedAt);
      assert.deepStrictEqual(patch, { stoppedAt });
      assert.isTrue(Schema.is(TrackedTime)(timeEntry));
      assert.isTrue(TrackedTime.isTimeEntry(timeEntry));
      assert.isTrue(Result.isFailure(missingStop));
      assert.isTrue(Result.isFailure(nullStop));
    })
  );

  it.effect(
    "creates only Time Entries whose stop is not before their start",
    () =>
      Effect.gen(function* () {
        const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
        const created = yield* TimeEntry.create({
          id: domainTrackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt,
          stoppedAt,
        });
        const encoded = yield* Schema.encodeEffect(TimeEntry.schema)(created);
        const decoded = yield* TimeEntry.decode(encoded);
        const rejected = yield* TimeEntry.create({
          id: domainTrackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
        }).pipe(Effect.result);

        assert.deepStrictEqual(created.stoppedAt, stoppedAt);
        assert.deepStrictEqual(decoded, created);
        assert.isTrue(Result.isFailure(rejected));
        if (Result.isFailure(rejected)) {
          assert.instanceOf(rejected.failure, StopBeforeStartError);
        }
      })
  );

  it.effect("completes a Timer without changing its retained facts", () =>
    Effect.gen(function* () {
      const timer = Timer.make({
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      });
      const completed = yield* TimeEntry.complete(timer, startedAt);

      assert.strictEqual(completed.id, timer.id);
      assert.strictEqual(completed.workspaceId, timer.workspaceId);
      assert.strictEqual(completed.workspaceMemberId, timer.workspaceMemberId);
      assert.strictEqual(completed.projectId, timer.projectId);
      assert.strictEqual(completed.startedAt, timer.startedAt);
      assert.strictEqual(completed.stoppedAt, timer.startedAt);
    })
  );

  it.effect("merges a complete correction before validating its interval", () =>
    Effect.gen(function* () {
      const timeEntry = makeTimeEntry({
        id: domainTrackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
      });
      const corrected = yield* TimeEntry.correct(
        timeEntry,
        TimeEntry.patch.make({
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
        })
      );
      const rejected = yield* TimeEntry.correct(
        timeEntry,
        TimeEntry.patch.make({
          startedAt: DateTime.makeUnsafe("2026-07-20T10:00:01Z"),
        })
      ).pipe(Effect.result);

      assert.deepStrictEqual(
        corrected.startedAt,
        DateTime.makeUnsafe("2026-07-20T11:00:00Z")
      );
      assert.deepStrictEqual(
        corrected.stoppedAt,
        DateTime.makeUnsafe("2026-07-20T12:00:00Z")
      );
      assert.isTrue(Result.isFailure(rejected));
      if (Result.isFailure(rejected)) {
        assert.instanceOf(rejected.failure, StopBeforeStartError);
      }
    })
  );

  it.effect(
    "rejects persisted or transported Time Entries with an invalid interval",
    () =>
      Effect.gen(function* () {
        const decoded = yield* TimeEntry.decode({
          _tag: "TimeEntry",
          id: domainTrackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
        }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(decoded));
      })
  );
});

const makeHarness = (initial: ReadonlyArray<TrackedTime>) =>
  Effect.gen(function* () {
    const trackedTimes = yield* Ref.make(initial);
    const repository = TimeTrackingRepository.of({
      deleteTimeEntry: ({ scope, trackedTimeId }) =>
        Effect.gen(function* () {
          const current = yield* repository.get({ scope, trackedTimeId });
          if (TrackedTime.isTimer(current)) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Expected a Time Entry" })
            );
          }
          yield* Ref.update(trackedTimes, (all) =>
            all.filter(
              (candidate) =>
                candidate.workspaceId !== scope.workspaceId ||
                candidate.workspaceMemberId !== scope.workspaceMemberId ||
                candidate.id !== trackedTimeId
            )
          );
          return current;
        }),
      findRunning: ({ scope }) =>
        Ref.get(trackedTimes).pipe(
          Effect.map((all) =>
            Option.fromNullishOr(
              all.find(
                (candidate): candidate is Timer =>
                  candidate.workspaceId === scope.workspaceId &&
                  candidate.workspaceMemberId === scope.workspaceMemberId &&
                  TrackedTime.isTimer(candidate)
              )
            )
          )
        ),
      get: ({ scope, trackedTimeId }) =>
        Effect.gen(function* () {
          const trackedTime = (yield* Ref.get(trackedTimes)).find(
            (candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === trackedTimeId
          );
          if (trackedTime === undefined) {
            return yield* Effect.fail(
              new TrackedTimeNotFoundError({ trackedTimeId })
            );
          }
          return trackedTime;
        }),
      insertTimeEntry: ({ scope, timeEntry }) =>
        Effect.gen(function* () {
          if (
            timeEntry.workspaceId !== scope.workspaceId ||
            timeEntry.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Tracked Time ownership mismatch" })
            );
          }
          const all = yield* Ref.get(trackedTimes);
          if (all.some((candidate) => candidate.id === timeEntry.id)) {
            return yield* Effect.fail(
              new TrackedTimeAlreadyExistsError({
                trackedTimeId: timeEntry.id,
              })
            );
          }
          yield* Ref.set(trackedTimes, [...all, timeEntry]);
          return timeEntry;
        }),
      insertTimer: ({ scope, timer }) =>
        Effect.gen(function* () {
          if (
            timer.workspaceId !== scope.workspaceId ||
            timer.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Tracked Time ownership mismatch" })
            );
          }
          const all = yield* Ref.get(trackedTimes);
          if (all.some((candidate) => candidate.id === timer.id)) {
            return yield* Effect.fail(
              new TrackedTimeAlreadyExistsError({
                trackedTimeId: timer.id,
              })
            );
          }
          const running = all.find(
            (candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              TrackedTime.isTimer(candidate)
          );
          if (running !== undefined) {
            return yield* Effect.fail(
              new TimerAlreadyRunningError({
                workspaceMemberId: scope.workspaceMemberId,
                runningTrackedTimeId: running.id,
              })
            );
          }
          yield* Ref.set(trackedTimes, [...all, timer]);
          return timer;
        }),
      completeTimer: ({ scope, timeEntry }) =>
        Effect.gen(function* () {
          const { id: trackedTimeId, stoppedAt } = timeEntry;
          const current = yield* repository.get({ scope, trackedTimeId });
          if (TrackedTime.isTimeEntry(current)) {
            return current;
          }
          const completed = yield* TimeEntry.complete(current, stoppedAt).pipe(
            Effect.orDie
          );
          yield* Ref.update(trackedTimes, (all) =>
            all.map((candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === trackedTimeId
                ? completed
                : candidate
            )
          );
          return completed;
        }),
      updateTimeEntry: ({ scope, trackedTimeId, patch }) =>
        Effect.gen(function* () {
          const current = yield* repository.get({ scope, trackedTimeId });
          if (TrackedTime.isTimer(current)) {
            return yield* Effect.fail(
              new TrackedTimeNotFoundError({ trackedTimeId })
            );
          }
          const updated = yield* TimeEntry.correct(current, patch).pipe(
            Effect.orDie
          );
          yield* Ref.update(trackedTimes, (all) =>
            all.map((candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === trackedTimeId
                ? updated
                : candidate
            )
          );
          return updated;
        }),
    });

    return { repository };
  });

timeTrackingRepositoryContract("in-memory reference adapter", makeHarness);
timeTrackingCommandsContract("in-memory reference adapter", makeHarness);
