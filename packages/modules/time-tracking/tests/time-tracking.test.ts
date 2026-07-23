import { assert, describe, it } from "@effect/vitest";
import {
  RepositoryError,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import {
  TimeEntry,
  TimeRecord,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
  Timer,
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
const makeTimeEntry = (input: Omit<TimeEntry.Type, "_tag">) =>
  TimeEntry.Schema.make(input);

describe("TimeRecord domain variants", () => {
  it.effect("constructs and decodes Timer without a stoppedAt property", () =>
    Effect.gen(function* () {
      const timer = Timer.Schema.make({
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      });
      const timerHasNoStoppedAt: "stoppedAt" extends keyof Timer.Type
        ? false
        : true = true;
      const decoded = yield* Schema.decodeUnknownEffect(TimeRecord.Schema)({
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
      assert.isTrue(Schema.is(Timer.Schema)(timer));
      assert.isTrue(Schema.is(TimeRecord.Schema)(timer));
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
      const patch = TimeEntry.Update.make({ stoppedAt });
      const stoppedAtIsRequired: undefined extends TimeEntry.Type["stoppedAt"]
        ? false
        : true = true;
      const missingStop = yield* Schema.decodeUnknownEffect(TimeEntry.Schema)({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      }).pipe(Effect.result);
      const nullStop = yield* Schema.decodeUnknownEffect(TimeEntry.Schema)({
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
      assert.isTrue(Schema.is(TimeRecord.Schema)(timeEntry));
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
        const created = yield* TimeEntry.create(
          { workspaceId, workspaceMemberId },
          {
            id: domainTimeRecordId,
            projectId: null,
            startedAt,
            stoppedAt,
          }
        );
        const encoded = yield* Schema.encodeEffect(TimeEntry.Schema)(created);
        const decoded = yield* Schema.decodeUnknownEffect(TimeEntry.Schema)(
          encoded
        );
        const rejected = yield* TimeEntry.create(
          { workspaceId, workspaceMemberId },
          {
            id: domainTimeRecordId,
            projectId: null,
            startedAt,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
          }
        ).pipe(Effect.result);

        assert.deepStrictEqual(created.stoppedAt, stoppedAt);
        assert.deepStrictEqual(decoded, created);
        assert.isTrue(Result.isFailure(rejected));
        if (Result.isFailure(rejected)) {
          assert.isTrue(Schema.isSchemaError(rejected.failure));
        }
      })
  );

  it.effect("stops a Timer without changing its retained facts", () =>
    Effect.gen(function* () {
      const timer = Timer.Schema.make({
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
        TimeEntry.Update.make({
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
        })
      );
      const rejected = yield* TimeEntry.update(
        timeEntry,
        TimeEntry.Update.make({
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
        assert.isTrue(Schema.isSchemaError(rejected.failure));
      }
    })
  );
});

const makeHarness = (initial: ReadonlyArray<TimeRecord.Type>) =>
  Effect.gen(function* () {
    const timeRecords = yield* Ref.make(initial);
    const repository = TimeTrackingRepository.of({
      delete: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          if (
            timeRecord.workspaceId !== scope.workspaceId ||
            timeRecord.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record ownership mismatch" })
            );
          }
          yield* repository.get({ scope, timeRecordId: timeRecord.id });
          yield* Ref.update(timeRecords, (all) =>
            all.filter(
              (candidate) =>
                candidate.workspaceId !== scope.workspaceId ||
                candidate.workspaceMemberId !== scope.workspaceMemberId ||
                candidate.id !== timeRecord.id
            )
          );
          return timeRecord;
        }),
      findTimer: ({ scope }) =>
        Ref.get(timeRecords).pipe(
          Effect.map((all) =>
            Option.fromNullishOr(
              all.find(
                (candidate): candidate is Timer.Type =>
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
      insert: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          if (
            timeRecord.workspaceId !== scope.workspaceId ||
            timeRecord.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record ownership mismatch" })
            );
          }
          const all = yield* Ref.get(timeRecords);
          if (all.some((candidate) => candidate.id === timeRecord.id)) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record already exists" })
            );
          }
          yield* Ref.set(timeRecords, [...all, timeRecord]);
          return timeRecord;
        }),
      update: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          if (
            timeRecord.workspaceId !== scope.workspaceId ||
            timeRecord.workspaceMemberId !== scope.workspaceMemberId
          ) {
            return yield* Effect.fail(
              new RepositoryError({ cause: "Time Record ownership mismatch" })
            );
          }
          yield* repository.get({ scope, timeRecordId: timeRecord.id });
          yield* Ref.update(timeRecords, (all) =>
            all.map((candidate) =>
              candidate.workspaceId === scope.workspaceId &&
              candidate.workspaceMemberId === scope.workspaceMemberId &&
              candidate.id === timeRecord.id
                ? timeRecord
                : candidate
            )
          );
          return timeRecord;
        }),
    });

    return { repository };
  });

timeTrackingRepositoryContract("in-memory reference adapter", makeHarness);
timeTrackingCommandsContract("in-memory reference adapter", makeHarness);
