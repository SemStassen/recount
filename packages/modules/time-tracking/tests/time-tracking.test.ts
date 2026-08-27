import { assert, describe, it } from "@effect/vitest";
import { RepositoryError } from "@recount/kernel";
import {
  InvalidTimeEntryIntervalError,
  TimeEntry,
  TimeEntryPatch,
  TimeRecord,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
  Timer,
  stopTimer,
  updateTimeEntry,
  isTimer,
  isTimeEntry,
} from "@recount/time-tracking";
import type {
  CreateTimeEntryCommand,
  TimeRecordScope,
} from "@recount/time-tracking";
import {
  timeTrackingCommandsContract,
  makeTimeTrackingFixtures,
  timeTrackingRepositoryContract,
} from "@recount/time-tracking/testing";
import { DateTime, Effect, Option, Ref, Schema } from "effect";

const {
  workspaceId,
  workspaceMemberId,
  timeRecordId: domainTimeRecordId,
} = makeTimeTrackingFixtures();
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");

const createTimeEntry = (
  scope: TimeRecordScope,
  command: CreateTimeEntryCommand
) =>
  Schema.decodeUnknownEffect(TimeEntry)({
    _tag: "TimeEntry",
    ...command,
    workspaceId: scope.workspaceId,
    workspaceMemberId: scope.workspaceMemberId,
  });

describe("TimeRecord domain variants", () => {
  it.effect("constructs and decodes Timer without a stoppedAt property", () =>
    Effect.gen(function* () {
      const timer = Timer.make({
        _tag: "Timer",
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
      assert.isTrue(isTimer(decoded));
    })
  );

  it.effect("requires a non-null stoppedAt when decoding TimeEntry", () =>
    Effect.gen(function* () {
      const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
      const timeEntry = yield* TimeEntry.makeEffect({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt,
      });
      const patch = TimeEntryPatch.make({ stoppedAt });
      const stoppedAtIsRequired: undefined extends TimeEntry["stoppedAt"]
        ? false
        : true = true;
      const missingStop = yield* Schema.decodeUnknownEffect(TimeEntry)({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
      }).pipe(Effect.flip);
      const nullStop = yield* Schema.decodeUnknownEffect(TimeEntry)({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: null,
      }).pipe(Effect.flip);

      assert.strictEqual(timeEntry._tag, "TimeEntry");
      assert.isTrue(stoppedAtIsRequired);
      assert.deepStrictEqual(timeEntry.stoppedAt, stoppedAt);
      assert.deepStrictEqual(patch, { stoppedAt });
      assert.isTrue(Schema.is(TimeRecord)(timeEntry));
      assert.isTrue(isTimeEntry(timeEntry));
      assert.isTrue(Schema.isSchemaError(missingStop));
      assert.isTrue(Schema.isSchemaError(nullStop));
    })
  );

  it.effect("round trips a Time Entry through the Time Record union", () =>
    Effect.gen(function* () {
      const timeEntry = yield* TimeEntry.makeEffect({
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
      });
      const encoded = yield* Schema.encodeEffect(TimeRecord)(timeEntry);
      const decoded = yield* Schema.decodeUnknownEffect(TimeRecord)(encoded);

      assert.strictEqual(decoded._tag, "TimeEntry");
      assert.deepStrictEqual(decoded, timeEntry);
    })
  );

  it.effect(
    "creates only Time Entries whose stop is not before their start",
    () =>
      Effect.gen(function* () {
        const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
        const created = yield* createTimeEntry(
          { workspaceId, workspaceMemberId },
          {
            id: domainTimeRecordId,
            projectId: null,
            startedAt,
            stoppedAt,
          }
        );
        const encoded = yield* Schema.encodeEffect(TimeEntry)(created);
        const decoded = yield* Schema.decodeUnknownEffect(TimeEntry)(encoded);
        const rejected = yield* createTimeEntry(
          { workspaceId, workspaceMemberId },
          {
            id: domainTimeRecordId,
            projectId: null,
            startedAt,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
          }
        ).pipe(Effect.flip);

        assert.deepStrictEqual(created.stoppedAt, stoppedAt);
        assert.deepStrictEqual(decoded, created);
        assert.isTrue(Schema.isSchemaError(rejected));
      })
  );

  it.effect(
    "allows equal start and stop times without changing retained facts",
    () =>
      Effect.gen(function* () {
        const timer = Timer.make({
          _tag: "Timer",
          id: domainTimeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt,
        });
        const stopped = yield* stopTimer(timer, startedAt);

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
      const timeEntry = yield* TimeEntry.makeEffect({
        _tag: "TimeEntry",
        id: domainTimeRecordId,
        workspaceId,
        workspaceMemberId,
        projectId: null,
        startedAt,
        stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
      });
      const updated = yield* updateTimeEntry(
        timeEntry,
        TimeEntryPatch.make({
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
        })
      );
      const rejected = yield* updateTimeEntry(
        timeEntry,
        TimeEntryPatch.make({
          startedAt: DateTime.makeUnsafe("2026-07-20T10:00:01Z"),
        })
      ).pipe(Effect.flip);

      assert.deepStrictEqual(
        updated.startedAt,
        DateTime.makeUnsafe("2026-07-20T11:00:00Z")
      );
      assert.deepStrictEqual(
        updated.stoppedAt,
        DateTime.makeUnsafe("2026-07-20T12:00:00Z")
      );
      assert.instanceOf(rejected, InvalidTimeEntryIntervalError);
    })
  );
});

const makeHarness = (initial: ReadonlyArray<TimeRecord>) =>
  Effect.gen(function* () {
    const timeRecords = yield* Ref.make(initial);
    const findById: TimeTrackingRepository["Service"]["findById"] = ({
      scope,
      timeRecordId,
    }) =>
      Ref.get(timeRecords).pipe(
        Effect.map((all) =>
          Option.fromNullishOr(
            all.find(
              (candidate) =>
                candidate.workspaceId === scope.workspaceId &&
                candidate.workspaceMemberId === scope.workspaceMemberId &&
                candidate.id === timeRecordId
            )
          )
        )
      );
    const requireExisting = (params: {
      readonly scope: TimeRecordScope;
      readonly timeRecordId: TimeRecord["id"];
    }) =>
      findById(params).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.fail(
                new TimeRecordNotFoundError({
                  timeRecordId: params.timeRecordId,
                })
              ),
            onSome: Effect.succeed,
          })
        )
      );
    const repository = TimeTrackingRepository.of({
      delete: Effect.fn("TimeTrackingRepository.Test.delete")(function* ({
        scope,
        timeRecord,
      }) {
        if (
          timeRecord.workspaceId !== scope.workspaceId ||
          timeRecord.workspaceMemberId !== scope.workspaceMemberId
        ) {
          return yield* Effect.fail(
            new RepositoryError.Unexpected({
              cause: "Time Record ownership mismatch",
            })
          );
        }
        yield* requireExisting({ scope, timeRecordId: timeRecord.id });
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
      findTimer: Effect.fn("TimeTrackingRepository.Test.findTimer")(
        ({ scope }) =>
          Ref.get(timeRecords).pipe(
            Effect.map((all) =>
              Option.fromNullishOr(
                all.find(
                  (candidate): candidate is Timer =>
                    candidate.workspaceId === scope.workspaceId &&
                    candidate.workspaceMemberId === scope.workspaceMemberId &&
                    isTimer(candidate)
                )
              )
            )
          )
      ),
      findById,
      insert: Effect.fn("TimeTrackingRepository.Test.insert")(function* ({
        scope,
        timeRecord,
      }) {
        if (
          timeRecord.workspaceId !== scope.workspaceId ||
          timeRecord.workspaceMemberId !== scope.workspaceMemberId
        ) {
          return yield* Effect.fail(
            new RepositoryError.Unexpected({
              cause: "Time Record ownership mismatch",
            })
          );
        }
        const all = yield* Ref.get(timeRecords);
        if (all.some((candidate) => candidate.id === timeRecord.id)) {
          return yield* Effect.fail(
            new RepositoryError.Unexpected({
              cause: "Time Record already exists",
            })
          );
        }
        yield* Ref.set(timeRecords, [...all, timeRecord]);
        return timeRecord;
      }),
      update: Effect.fn("TimeTrackingRepository.Test.update")(function* ({
        scope,
        timeRecord,
      }) {
        if (
          timeRecord.workspaceId !== scope.workspaceId ||
          timeRecord.workspaceMemberId !== scope.workspaceMemberId
        ) {
          return yield* Effect.fail(
            new RepositoryError.Unexpected({
              cause: "Time Record ownership mismatch",
            })
          );
        }
        yield* requireExisting({ scope, timeRecordId: timeRecord.id });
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
