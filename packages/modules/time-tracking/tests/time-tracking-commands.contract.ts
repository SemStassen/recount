import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  ExpectedTimeEntryError,
  StopBeforeStartError,
  StartTimer,
  StopTimer,
  TimeEntry,
  TimerAlreadyRunningError,
  Timer,
  TimeTrackingCommands,
  TimeTrackingRepository,
  TrackedTime,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import { DateTime, Effect, Result, Schema } from "effect";
import * as TestClock from "effect/testing/TestClock";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-400000000001");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-400000000002"
);
const scope = { workspaceId, workspaceMemberId };
const otherWorkspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-400000000003"
);
const otherMemberScope = {
  workspaceId,
  workspaceMemberId: otherWorkspaceMemberId,
};
const trackedTimeId = decode(TrackedTimeId)(
  "01890f47-7c00-7000-8000-400000000004"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-400000000005");
const defaultStart = Date.parse("2026-07-20T09:00:00Z");
const makeTimeEntry = (input: Omit<TimeEntry, "_tag">) =>
  decode(TimeEntry.schema)({ _tag: "TimeEntry", ...input });

export interface TimeTrackingCommandsHarness {
  readonly repository: TimeTrackingRepository["Service"];
}

export type MakeTimeTrackingCommandsHarness = (
  initial: ReadonlyArray<TrackedTime>
) => Effect.Effect<TimeTrackingCommandsHarness>;

const makeCommands = (repository: TimeTrackingRepository["Service"]) =>
  TimeTrackingCommands.make.pipe(
    Effect.provideService(TimeTrackingRepository, repository)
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
        const input = yield* Schema.decodeUnknownEffect(StartTimer.Input)({});
        const command = yield* StartTimer.Command.makeEffect(input);
        const started: Timer = yield* commands.start({
          scope,
          command,
        });

        assert.isTrue(Schema.is(TrackedTimeId)(command.trackedTimeId));
        assert.strictEqual(started.id, command.trackedTimeId);
        assert.strictEqual(started.workspaceId, workspaceId);
        assert.strictEqual(started.workspaceMemberId, workspaceMemberId);
        assert.isNull(started.projectId);
        assert.strictEqual(started._tag, "Timer");
        assert.isFalse("stoppedAt" in started);
        assert.isTrue(TrackedTime.isTimer(started));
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
          const start = yield* Schema.decodeUnknownEffect(StartTimer.Command)({
            projectId: null,
          }).pipe(Effect.result);
          const stop = yield* Schema.decodeUnknownEffect(StopTimer.Command)({
            trackedTimeId,
          }).pipe(Effect.result);
          const create = yield* Schema.decodeUnknownEffect(
            CreateTimeEntry.Command
          )({
            startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          }).pipe(Effect.result);
          const nullableUpdate = yield* Schema.decodeUnknownEffect(
            UpdateTimeEntry.Command
          )({ trackedTimeId, patch: { stoppedAt: null } }).pipe(Effect.result);

          assert.isTrue(Result.isFailure(start));
          assert.isTrue(Result.isFailure(stop));
          assert.isTrue(Result.isFailure(create));
          assert.isTrue(Result.isFailure(nullableUpdate));
        })
    );

    it.effect("allows at most one Timer per Workspace Member", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const blockedCommand = yield* StartTimer.Command.makeEffect({
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const blocked = yield* commands
          .start({ scope, command: blockedCommand })
          .pipe(Effect.result);
        const otherMemberCommand = yield* StartTimer.Command.makeEffect({
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const otherMember = yield* commands.start({
          scope: otherMemberScope,
          command: otherMemberCommand,
        });

        assert.isTrue(Result.isFailure(blocked));
        if (Result.isFailure(blocked)) {
          assert.instanceOf(blocked.failure, TimerAlreadyRunningError);
        }
        assert.strictEqual(
          otherMember.workspaceMemberId,
          otherWorkspaceMemberId
        );
      })
    );

    it.effect("stops a Timer without changing identity and is idempotent", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        yield* TestClock.setTime(defaultStart);
        const command = yield* StopTimer.Command.makeEffect({ trackedTimeId });
        const stopped: TimeEntry = yield* commands.stop({
          scope,
          command,
        });
        const laterCommand = yield* StopTimer.Command.makeEffect({
          trackedTimeId,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const repeated = yield* commands.stop({
          scope,
          command: laterCommand,
        });

        assert.strictEqual(stopped.id, trackedTimeId);
        assert.strictEqual(stopped._tag, "TimeEntry");
        assert.isTrue(TrackedTime.isTimeEntry(stopped));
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
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* StopTimer.Command.makeEffect({
          trackedTimeId,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
        });
        const result = yield* commands
          .stop({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, StopBeforeStartError);
        }
      })
    );

    it.effect("creates a completed Time Entry while a Timer is running", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* CreateTimeEntry.Command.makeEffect({
          projectId,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const created: TimeEntry = yield* commands.create({
          scope,
          command,
        });

        assert.isTrue(Schema.is(TrackedTimeId)(created.id));
        assert.strictEqual(created.projectId, projectId);
        assert.strictEqual(created._tag, "TimeEntry");
        assert.isTrue(TrackedTime.isTimeEntry(created));
      })
    );

    it.effect("rejects a manual Time Entry with an invalid range", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* CreateTimeEntry.Command.makeEffect({
          trackedTimeId,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const result = yield* commands
          .create({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, StopBeforeStartError);
        }
      })
    );

    it.effect("applies a sparse correction to a Time Entry", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([completed]);
        const commands = yield* makeCommands(harness.repository);
        const correctedStart = DateTime.makeUnsafe("2026-07-20T08:30:00Z");
        const command = yield* UpdateTimeEntry.Command.makeEffect({
          trackedTimeId,
          patch: { projectId: null, startedAt: correctedStart },
        });
        const updated: TimeEntry = yield* commands.update({
          scope,
          command,
        });

        assert.deepStrictEqual(updated.startedAt, correctedStart);
        assert.isNull(updated.projectId);
        assert.deepStrictEqual(updated.stoppedAt, completed.stoppedAt);
        assert.strictEqual(updated._tag, "TimeEntry");
      })
    );

    it.effect("rejects updates to a Timer", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntry.Command.makeEffect({
          trackedTimeId,
          patch: { projectId },
        });
        const result = yield* commands
          .update({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ExpectedTimeEntryError);
        }
      })
    );

    it.effect("validates the resulting range after a sparse correction", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([completed]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntry.Command.makeEffect({
          trackedTimeId,
          patch: {
            startedAt: DateTime.makeUnsafe("2026-07-20T09:00:01Z"),
          },
        });
        const result = yield* commands
          .update({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, StopBeforeStartError);
        }
      })
    );

    it.effect("treats an empty correction as a no-op", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([completed]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateTimeEntry.Command.makeEffect({
          trackedTimeId,
          patch: {},
        });
        const result = yield* commands.update({
          scope,
          command,
        });

        assert.strictEqual(result, completed);
      })
    );

    it.effect("deletes and returns a completed Time Entry", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
        });
        const harness = yield* makeHarness([completed]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* DeleteTimeEntry.Command.makeEffect({
          trackedTimeId,
        });
        const deleted: TimeEntry = yield* commands.delete({
          scope,
          command,
        });
        const afterDelete = yield* harness.repository
          .get({ scope, trackedTimeId })
          .pipe(Effect.result);

        assert.strictEqual(deleted, completed);
        assert.strictEqual(deleted._tag, "TimeEntry");
        assert.isTrue(Result.isFailure(afterDelete));
      })
    );

    it.effect("rejects deleting a Timer", () =>
      Effect.gen(function* () {
        const running = Timer.make({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T08:00:00Z"),
        });
        const harness = yield* makeHarness([running]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* DeleteTimeEntry.Command.makeEffect({
          trackedTimeId,
        });
        const result = yield* commands
          .delete({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ExpectedTimeEntryError);
        }
      })
    );
  });
};
