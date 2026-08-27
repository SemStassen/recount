import { assert, describe, it } from "@effect/vitest";
import { TimeRecordId } from "@recount/kernel";
import type {
  TimeTrackingRepository,
  TimeRecord,
} from "@recount/time-tracking";
import {
  Timer,
  TimeEntry,
  isTimer,
  isTimeEntry,
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  InvalidTimeEntryIntervalError,
  StartTimerCommand,
  StopTimerCommand,
  TimeEntryExpectedError,
  TimeTrackingCommands,
  TimerAlreadyRunningError,
  UpdateTimeEntryCommand,
} from "@recount/time-tracking";
import { DateTime, Effect, Option, Schema } from "effect";
import * as TestClock from "effect/testing/TestClock";

import {
  makeTimeTrackingFixtures,
  makeTimeTrackingTestLayer,
} from "./time-tracking-test-support.ts";

const {
  workspaceId,
  workspaceMemberId,
  scope,
  otherWorkspaceMemberId,
  timeRecordId,
  secondTimeRecordId,
  projectId,
} = makeTimeTrackingFixtures();
const otherMemberScope = {
  workspaceId,
  workspaceMemberId: otherWorkspaceMemberId,
};
const defaultStart = Date.parse("2026-07-20T09:00:00Z");
export interface TimeTrackingCommandsHarness {
  readonly repository: TimeTrackingRepository["Service"];
}

export type MakeTimeTrackingCommandsHarness = (
  initial: ReadonlyArray<TimeRecord>
) => Effect.Effect<TimeTrackingCommandsHarness>;

const makeCommands = (repository: TimeTrackingRepository["Service"]) =>
  TimeTrackingCommands.pipe(
    Effect.provide(makeTimeTrackingTestLayer(repository))
  );

export const timeTrackingCommandsContract = (
  label: string,
  makeHarness: MakeTimeTrackingCommandsHarness
) => {
  describe(`TimeTrackingCommands contract: ${label}`, () => {
    it.effect("materializes one stable command and starts a Timer", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(defaultStart);
        const harness = yield* makeHarness([]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* StartTimerCommand.makeEffect({});
        const started: Timer = yield* commands.startTimer({
          scope,
          command,
        });

        assert.isTrue(Schema.is(TimeRecordId)(command.id));
        assert.strictEqual(started.id, command.id);
        assert.strictEqual(started.workspaceId, workspaceId);
        assert.strictEqual(started.workspaceMemberId, workspaceMemberId);
        assert.isNull(started.projectId);
        assert.strictEqual(started._tag, "Timer");
        assert.isFalse("stoppedAt" in started);
        assert.isTrue(isTimer(started));
        assert.strictEqual(
          DateTime.toEpochMillis(started.startedAt),
          defaultStart
        );
      })
    );

    it.effect(
      "requires materialized fields when decoding untrusted commands",
      () =>
        Effect.gen(function* () {
          const start = yield* Schema.decodeUnknownEffect(StartTimerCommand)({
            projectId: null,
          }).pipe(Effect.flip);
          const stop = yield* Schema.decodeUnknownEffect(StopTimerCommand)({
            timeRecordId,
          }).pipe(Effect.flip);
          const create = yield* Schema.decodeUnknownEffect(
            CreateTimeEntryCommand
          )({
            startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          }).pipe(Effect.flip);
          const nullableUpdate = yield* Schema.decodeUnknownEffect(
            UpdateTimeEntryCommand
          )({ timeRecordId, patch: { stoppedAt: null } }).pipe(Effect.flip);

          assert.isTrue(Schema.isSchemaError(start));
          assert.isTrue(Schema.isSchemaError(stop));
          assert.isTrue(Schema.isSchemaError(create));
          assert.isTrue(Schema.isSchemaError(nullableUpdate));
        })
    );

    it.effect("allows at most one Timer per Workspace Member", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const blockedCommand = yield* StartTimerCommand.makeEffect({
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const blocked = yield* commands
          .startTimer({ scope, command: blockedCommand })
          .pipe(Effect.flip);
        const otherMemberCommand = yield* StartTimerCommand.makeEffect({
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const otherMember = yield* commands.startTimer({
          scope: otherMemberScope,
          command: otherMemberCommand,
        });

        assert.instanceOf(blocked, TimerAlreadyRunningError);
        assert.strictEqual(
          otherMember.workspaceMemberId,
          otherWorkspaceMemberId
        );
      })
    );

    it.effect("stops a Timer without changing identity and is idempotent", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        yield* TestClock.setTime(defaultStart);
        const command = yield* StopTimerCommand.makeEffect({
          timeRecordId,
        });
        const stopped: TimeEntry = yield* commands.stopTimer({
          scope,
          command,
        });
        const laterCommand = yield* StopTimerCommand.makeEffect({
          timeRecordId,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const repeated = yield* commands.stopTimer({
          scope,
          command: laterCommand,
        });

        assert.strictEqual(stopped.id, timeRecordId);
        assert.strictEqual(stopped._tag, "TimeEntry");
        assert.isTrue(isTimeEntry(stopped));
        assert.strictEqual(
          DateTime.toEpochMillis(stopped.stoppedAt),
          defaultStart
        );
        assert.strictEqual(repeated, stopped);
      })
    );

    it.effect("rejects stopping before the Timer started", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* StopTimerCommand.makeEffect({
          timeRecordId,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
        });
        const error = yield* commands
          .stopTimer({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, InvalidTimeEntryIntervalError);
      })
    );

    it.effect("starts a new Time Record after stopping a Timer", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const stopped = yield* commands.stopTimer({
          scope,
          command: yield* StopTimerCommand.makeEffect({
            timeRecordId,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
          }),
        });
        const next = yield* commands.startTimer({
          scope,
          command: yield* StartTimerCommand.makeEffect({
            id: secondTimeRecordId,
            startedAt: DateTime.makeUnsafe("2026-07-20T10:01:00Z"),
          }),
        });

        assert.strictEqual(stopped.id, timeRecordId);
        assert.strictEqual(stopped._tag, "TimeEntry");
        assert.strictEqual(next.id, secondTimeRecordId);
        assert.strictEqual(next._tag, "Timer");
      })
    );

    it.effect(
      "creates an overlapping Time Entry while a Timer is running",
      () =>
        Effect.gen(function* () {
          const running = Timer.make({
            _tag: "Timer",
            id: timeRecordId,
            workspaceId,
            workspaceMemberId,
            projectId: null,
            startedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
          });
          const harness = yield* makeHarness([running]);
          const commands = yield* makeCommands(harness.repository);
          const command = yield* CreateTimeEntryCommand.makeEffect({
            projectId,
            startedAt: DateTime.makeUnsafe("2026-07-20T09:30:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-07-20T10:30:00Z"),
          });
          const created: TimeEntry = yield* commands.createTimeEntry({
            scope,
            command,
          });

          assert.isTrue(Schema.is(TimeRecordId)(created.id));
          assert.strictEqual(created.projectId, projectId);
          assert.strictEqual(created._tag, "TimeEntry");
          assert.isTrue(isTimeEntry(created));
        })
    );

    it.effect("creates overlapping Time Entries", () =>
      Effect.gen(function* () {
        const existing = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
        });
        const harness = yield* makeHarness([existing]);
        const commands = yield* makeCommands(harness.repository);
        const created = yield* commands.createTimeEntry({
          scope,
          command: yield* CreateTimeEntryCommand.makeEffect({
            id: secondTimeRecordId,
            startedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
          }),
        });

        assert.strictEqual(created.id, secondTimeRecordId);
        assert.strictEqual(created._tag, "TimeEntry");
      })
    );

    it.effect("rejects a manual Time Entry with an invalid range", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* CreateTimeEntryCommand.makeEffect({
          id: timeRecordId,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const error = yield* commands
          .createTimeEntry({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, InvalidTimeEntryIntervalError);
      })
    );

    it.effect("applies a sparse update to a Time Entry", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const commands = yield* makeCommands(harness.repository);
        const updatedStart = DateTime.makeUnsafe("2026-07-20T08:30:00Z");
        const command = yield* UpdateTimeEntryCommand.makeEffect({
          timeRecordId,
          patch: { projectId: null, startedAt: updatedStart },
        });
        const updated: TimeEntry = yield* commands.updateTimeEntry({
          scope,
          command,
        });

        assert.deepStrictEqual(updated.startedAt, updatedStart);
        assert.isNull(updated.projectId);
        assert.deepStrictEqual(updated.stoppedAt, timeEntry.stoppedAt);
        assert.strictEqual(updated._tag, "TimeEntry");
      })
    );

    it.effect("rejects updates to a Timer", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntryCommand.makeEffect({
          timeRecordId,
          patch: { projectId },
        });
        const error = yield* commands
          .updateTimeEntry({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, TimeEntryExpectedError);
      })
    );

    it.effect("validates the resulting range after a sparse update", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntryCommand.makeEffect({
          timeRecordId,
          patch: {
            startedAt: DateTime.makeUnsafe("2026-07-20T09:00:01Z"),
          },
        });
        const error = yield* commands
          .updateTimeEntry({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, InvalidTimeEntryIntervalError);
      })
    );

    it.effect("treats an empty update as a no-op", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntryCommand.makeEffect({
          timeRecordId,
          patch: {},
        });
        const result = yield* commands.updateTimeEntry({
          scope,
          command,
        });

        assert.deepStrictEqual(result, timeEntry);
      })
    );

    it.effect("deletes and returns a Time Entry", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* DeleteTimeEntryCommand.makeEffect({
          timeRecordId,
        });
        const deleted: TimeEntry = yield* commands.deleteTimeEntry({
          scope,
          command,
        });
        const maybeDeletedTimeRecord = yield* harness.repository.findById({
          scope,
          timeRecordId,
        });

        assert.strictEqual(deleted, timeEntry);
        assert.strictEqual(deleted._tag, "TimeEntry");
        assert.isTrue(Option.isNone(maybeDeletedTimeRecord));
      })
    );

    it.effect("rejects deleting a Timer", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          _tag: "Timer",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* DeleteTimeEntryCommand.makeEffect({
          timeRecordId,
        });
        const error = yield* commands
          .deleteTimeEntry({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, TimeEntryExpectedError);
      })
    );
  });
};
