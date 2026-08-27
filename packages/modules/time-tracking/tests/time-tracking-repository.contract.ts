import { assert, describe, it } from "@effect/vitest";
import { RepositoryError } from "@recount/kernel";
import type {
  TimeTrackingRepository,
  TimeRecord,
} from "@recount/time-tracking";
import {
  Timer,
  stopTimer,
  TimeEntry,
  updateTimeEntry,
  isTimeEntry,
} from "@recount/time-tracking";
import { DateTime, Effect, Option } from "effect";

import {
  makeTimeRecordIdFixture,
  makeTimeTrackingFixtures,
} from "./time-tracking-test-support.ts";

const {
  workspaceId,
  otherWorkspaceId,
  workspaceMemberId,
  otherWorkspaceMemberId,
  timeRecordId,
  projectId,
  scope,
} = makeTimeTrackingFixtures();
const otherWorkspaceScope = {
  workspaceId: otherWorkspaceId,
  workspaceMemberId,
};
const otherMemberScope = {
  workspaceId,
  workspaceMemberId: otherWorkspaceMemberId,
};

export interface TimeTrackingRepositoryHarness {
  readonly repository: TimeTrackingRepository["Service"];
}

export type MakeTimeTrackingRepositoryHarness = (
  initial: ReadonlyArray<TimeRecord>
) => Effect.Effect<TimeTrackingRepositoryHarness>;

const existing = Timer.make({
  _tag: "Timer",
  id: timeRecordId,
  workspaceId,
  workspaceMemberId,
  projectId: null,
  startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
});

export const timeTrackingRepositoryContract = (
  label: string,
  makeHarness: MakeTimeTrackingRepositoryHarness
) => {
  describe(`TimeTrackingRepository contract: ${label}`, () => {
    it.effect("finds records within the Workspace and member scope", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([existing]);
        const { repository } = harness;
        const maybeTimeRecord = yield* repository.findById({
          scope,
          timeRecordId,
        });
        const maybeOutsideScopeTimeRecord = yield* repository.findById({
          scope: otherWorkspaceScope,
          timeRecordId,
        });
        const maybeOutsideMemberTimeRecord = yield* repository.findById({
          scope: otherMemberScope,
          timeRecordId,
        });

        assert.strictEqual(Option.getOrThrow(maybeTimeRecord), existing);
        assert.isTrue(Option.isNone(maybeOutsideScopeTimeRecord));
        assert.isTrue(Option.isNone(maybeOutsideMemberTimeRecord));
      })
    );

    it.effect("enforces global identity and explicit ownership on insert", () =>
      Effect.gen(function* () {
        const existingOutsideScope = Timer.make({
          _tag: "Timer",
          id: existing.id,
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const harness = yield* makeHarness([existingOutsideScope]);
        const { repository } = harness;
        const duplicate = yield* repository
          .insert({ scope, timeRecord: existing })
          .pipe(Effect.flip);
        const foreign = Timer.make({
          _tag: "Timer",
          id: makeTimeRecordIdFixture(),
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideOwnership = yield* repository
          .insert({ scope, timeRecord: foreign })
          .pipe(Effect.flip);
        const foreignMember = Timer.make({
          _tag: "Timer",
          id: makeTimeRecordIdFixture(),
          workspaceId: existing.workspaceId,
          workspaceMemberId: otherWorkspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideMemberOwnership = yield* repository
          .insert({
            scope,
            timeRecord: foreignMember,
          })
          .pipe(Effect.flip);

        assert.instanceOf(duplicate, RepositoryError.Unexpected);
        assert.instanceOf(outsideOwnership, RepositoryError.Unexpected);
        assert.instanceOf(outsideMemberOwnership, RepositoryError.Unexpected);
      })
    );

    it.effect("finds only the Timer in the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: makeTimeRecordIdFixture(),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: existing.startedAt,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry, existing]);
        const { repository } = harness;
        const timer = yield* repository.findTimer({
          scope,
        });
        const outsideScope = yield* repository.findTimer({
          scope: otherWorkspaceScope,
        });

        assert.deepStrictEqual(timer, Option.some(existing));
        assert.deepStrictEqual(outsideScope, Option.none());
      })
    );

    it.effect("stops a Timer without changing its identity", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([existing]);
        const { repository } = harness;
        const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
        const timeEntry = yield* stopTimer(existing, stoppedAt);
        const stopped = yield* repository.update({
          scope,
          timeRecord: timeEntry,
        });
        const repeated = yield* repository.update({
          scope,
          timeRecord: timeEntry,
        });
        const outsideScope = yield* repository
          .update({
            scope: otherWorkspaceScope,
            timeRecord: timeEntry,
          })
          .pipe(Effect.flip);

        assert.strictEqual(stopped._tag, "TimeEntry");
        if (!isTimeEntry(stopped)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(stopped.id, existing.id);
        assert.deepStrictEqual(stopped.startedAt, existing.startedAt);
        assert.deepStrictEqual(stopped.stoppedAt, stoppedAt);
        assert.strictEqual(repeated, stopped);
        assert.instanceOf(outsideScope, RepositoryError.Unexpected);
      })
    );

    it.effect("updates only a Time Entry inside the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const { repository } = harness;
        const updatedTimeEntry = yield* updateTimeEntry(timeEntry, {
          projectId,
        });
        const updated = yield* repository.update({
          scope,
          timeRecord: updatedTimeEntry,
        });
        const outsideScope = yield* repository
          .update({
            scope: otherWorkspaceScope,
            timeRecord: updatedTimeEntry,
          })
          .pipe(Effect.flip);

        assert.strictEqual(updated._tag, "TimeEntry");
        if (!isTimeEntry(updated)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(updated.projectId, projectId);
        assert.deepStrictEqual(updated.startedAt, timeEntry.startedAt);
        assert.deepStrictEqual(updated.stoppedAt, timeEntry.stoppedAt);
        assert.instanceOf(outsideScope, RepositoryError.Unexpected);
      })
    );

    it.effect("inserts a Time Entry while a Timer is running", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: makeTimeRecordIdFixture(),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-19T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-19T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing]);
        const { repository } = harness;
        const inserted = yield* repository.insert({
          scope,
          timeRecord: timeEntry,
        });

        assert.strictEqual(inserted, timeEntry);
        assert.strictEqual(inserted._tag, "TimeEntry");
      })
    );

    it.effect("deletes scoped Time Records", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.makeEffect({
          _tag: "TimeEntry",
          id: makeTimeRecordIdFixture(),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing, timeEntry]);
        const { repository } = harness;
        const outsideScope = yield* repository
          .delete({
            scope: otherMemberScope,
            timeRecord: timeEntry,
          })
          .pipe(Effect.flip);
        const deleted = yield* repository.delete({
          scope,
          timeRecord: timeEntry,
        });
        const deletedTimer = yield* repository.delete({
          scope,
          timeRecord: existing,
        });
        const maybeDeletedTimeRecord = yield* repository.findById({
          scope,
          timeRecordId: timeEntry.id,
        });
        assert.instanceOf(outsideScope, RepositoryError.Unexpected);
        assert.strictEqual(deleted, timeEntry);
        assert.strictEqual(deletedTimer, existing);
        assert.isTrue(Option.isNone(maybeDeletedTimeRecord));
      })
    );
  });
};
