import { assert, describe, it } from "@effect/vitest";
import {
  RepositoryError,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import {
  TimeEntry,
  StopBeforeStartError,
  Timer,
  TimeRecord,
  TimeRecordAlreadyExistsError,
  TimeRecordNotFoundError,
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
const domainTimeRecordId = decode(TimeRecordId)(
  "01890f47-7c00-7000-8000-200000000003"
);
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const makeTimeEntry = (input: Omit<TimeEntry, "_tag">) =>
  decode(TimeEntry.schema)({ _tag: "TimeEntry", ...input });

describe("TimeRecord domain variants", () => {
  it.effect("constructs and decodes Timer without a stoppedAt property", () =>
    Effect.gen(function* () {
      const timer = Timer.make({
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      });
      const timerHasNoStoppedAt: "stoppedAt" extends keyof Timer
        ? false
        : true = true;
      const decoded = yield* Schema.decodeUnknownEffect(TimeRecord)({
        _tag: "Timer",
        id: domainTimeRecordId,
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
      assert.isTrue(Schema.is(TimeRecord)(timer));
      assert.isTrue(TimeRecord.isTimer(decoded));
    })
  );

  it.effect("requires a non-null stoppedAt when decoding TimeEntry", () =>
    Effect.gen(function* () {
      const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
      const timeEntry = makeTimeEntry({
        id: domainTimeRecordId,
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
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      }).pipe(Effect.result);
      const nullStop = yield* TimeEntry.decode({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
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
      assert.isTrue(Schema.is(TimeRecord)(timeEntry));
      assert.isTrue(TimeRecord.isTimeEntry(timeEntry));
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
          id: domainTimeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt,
          stoppedAt,
        });
        const encoded = yield* Schema.encodeEffect(TimeEntry.schema)(created);
        const decoded = yield* TimeEntry.decode(encoded);
        const rejected = yield* TimeEntry.create({
          id: domainTimeRecordId,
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

  it.effect("stops a Timer without changing its retained facts", () =>
    Effect.gen(function* () {
      const timer = Timer.make({
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      });
      const stopped = yield* Timer.stop(timer, startedAt);

      assert.strictEqual(stopped.id, timer.id);
      assert.strictEqual(stopped.workspaceId, timer.workspaceId);
      assert.strictEqual(stopped.workspaceMemberId, timer.workspaceMemberId);
      assert.strictEqual(stopped.projectId, timer.projectId);
      assert.strictEqual(stopped.startedAt, timer.startedAt);
      assert.strictEqual(stopped.stoppedAt, timer.startedAt);
    })
  );

  it.effect("merges an update before validating its interval", () =>
    Effect.gen(function* () {
      const timeEntry = makeTimeEntry({
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
      });
      const updated = yield* TimeEntry.update(
        timeEntry,
        TimeEntry.patch.make({
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
        })
      );
      const rejected = yield* TimeEntry.update(
        timeEntry,
        TimeEntry.patch.make({
          startedAt: DateTime.makeUnsafe("2026-07-20T10:00:01Z"),
        })
      ).pipe(Effect.result);

      assert.deepStrictEqual(
        updated.startedAt,
        DateTime.makeUnsafe("2026-07-20T11:00:00Z")
      );
      assert.deepStrictEqual(
        updated.stoppedAt,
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
          id: domainTimeRecordId,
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

const makeHarness = (initial: ReadonlyArray<TimeRecord>) =>
  Effect.gen(function* () {
    const timeRecords = yield* Ref.make(initial);
    const repository = TimeTrackingRepository.of({
      deleteTimeEntry: ({ scope, timeRecordId }) =>
        Effect.gen(function* () {
          const current = yield* repository.get({ scope, timeRecordId });
          if (TimeRecord.isTimer(current)) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Expected a Time Entry" })
            );
          }
          yield* Ref.update(timeRecords, (all) =>
            all.filter(
              (candidate) =>
                candidate.workspaceId !== scope.workspaceId ||
                candidate.workspaceMemberId !== scope.workspaceMemberId ||
                candidate.id !== timeRecordId
            )
          );
          return current;
        }),
      findTimer: ({ scope }) =>
        Ref.get(timeRecords).pipe(
          Effect.map((all) =>
            Option.fromNullishOr(
              all.find(
                (candidate): candidate is Timer =>
                  candidate.workspaceId === scope.workspaceId &&
                  candidate.workspaceMemberId === scope.workspaceMemberId &&
                  TimeRecord.isTimer(candidate)
              )
            )
          )
        ),
      get: ({ scope, timeRecordId }) =>
        Effect.gen(function* () {
          const timeRecord = (yield* Ref.get(timeRecords)).find(
            (candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === timeRecordId
          );
          if (timeRecord === undefined) {
            return yield* Effect.fail(
              new TimeRecordNotFoundError({ timeRecordId })
            );
          }
          return timeRecord;
        }),
      insertTimeEntry: ({ scope, timeEntry }) =>
        Effect.gen(function* () {
          if (
            timeEntry.workspaceId !== scope.workspaceId ||
            timeEntry.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record ownership mismatch" })
            );
          }
          const all = yield* Ref.get(timeRecords);
          if (all.some((candidate) => candidate.id === timeEntry.id)) {
            return yield* Effect.fail(
              new TimeRecordAlreadyExistsError({
                timeRecordId: timeEntry.id,
              })
            );
          }
          yield* Ref.set(timeRecords, [...all, timeEntry]);
          return timeEntry;
        }),
      insertTimer: ({ scope, timer }) =>
        Effect.gen(function* () {
          if (
            timer.workspaceId !== scope.workspaceId ||
            timer.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record ownership mismatch" })
            );
          }
          const all = yield* Ref.get(timeRecords);
          if (all.some((candidate) => candidate.id === timer.id)) {
            return yield* Effect.fail(
              new TimeRecordAlreadyExistsError({
                timeRecordId: timer.id,
              })
            );
          }
          const running = all.find(
            (candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              TimeRecord.isTimer(candidate)
          );
          if (running !== undefined) {
            return yield* Effect.fail(
              new TimerAlreadyRunningError({
                workspaceMemberId: scope.workspaceMemberId,
                runningTimeRecordId: running.id,
              })
            );
          }
          yield* Ref.set(timeRecords, [...all, timer]);
          return timer;
        }),
      stopTimer: ({ scope, timeEntry }) =>
        Effect.gen(function* () {
          const { id: timeRecordId, stoppedAt } = timeEntry;
          const current = yield* repository.get({ scope, timeRecordId });
          if (TimeRecord.isTimeEntry(current)) {
            return current;
          }
          const stopped = yield* Timer.stop(current, stoppedAt).pipe(
            Effect.orDie
          );
          yield* Ref.update(timeRecords, (all) =>
            all.map((candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === timeRecordId
                ? stopped
                : candidate
            )
          );
          return stopped;
        }),
      updateTimeEntry: ({ scope, timeRecordId, patch }) =>
        Effect.gen(function* () {
          const current = yield* repository.get({ scope, timeRecordId });
          if (TimeRecord.isTimer(current)) {
            return yield* Effect.fail(
              new TimeRecordNotFoundError({ timeRecordId })
            );
          }
          const updated = yield* TimeEntry.update(current, patch).pipe(
            Effect.orDie
          );
          yield* Ref.update(timeRecords, (all) =>
            all.map((candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === timeRecordId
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
