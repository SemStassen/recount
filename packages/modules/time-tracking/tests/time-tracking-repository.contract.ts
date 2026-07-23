import { assert, describe, it } from "@effect/vitest";
import { RepositoryError } from "@recount/core";
import type { TimeTrackingRepository } from "@recount/time-tracking";
import {
  TimeEntry,
  TimeRecord,
  TimeRecordNotFoundError,
  Timer,
} from "@recount/time-tracking";
import { DateTime, Effect, Option } from "effect";

import {
  makeTimeRecordIdFixture,
  makeTimeTrackingFixtures,
} from "./time-tracking-test-support";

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
  initial: ReadonlyArray<TimeRecord.Type>
) => Effect.Effect<TimeTrackingRepositoryHarness>;

const existing = Timer.Schema.make({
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
    it.effect("requires Workspace and Workspace Member scoped retrieval", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([existing]);
        const { repository } = harness;
        const found = yield* repository.get({
          scope,
          timeRecordId,
        });
        const outsideScope = yield* repository
          .get({
            scope: otherWorkspaceScope,
            timeRecordId,
          })
          .pipe(Effect.flip);
        const outsideMember = yield* repository
          .get({
            scope: otherMemberScope,
            timeRecordId,
          })
          .pipe(Effect.flip);

        assert.strictEqual(found, existing);
        assert.instanceOf(outsideScope, TimeRecordNotFoundError);
        assert.instanceOf(outsideMember, TimeRecordNotFoundError);
      })
    );

    it.effect("enforces global identity and explicit ownership on insert", () =>
      Effect.gen(function* () {
        const existingOutsideScope = Timer.Schema.make({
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
        const foreign = Timer.Schema.make({
          id: makeTimeRecordIdFixture(),
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideOwnership = yield* repository
          .insert({ scope, timeRecord: foreign })
          .pipe(Effect.flip);
        const foreignMember = Timer.Schema.make({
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

        assert.instanceOf(duplicate, RepositoryError);
        assert.instanceOf(outsideOwnership, RepositoryError);
        assert.instanceOf(outsideMemberOwnership, RepositoryError);
      })
    );

    it.effect("finds only the Timer in the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.Schema.makeEffect({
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
        const timeEntry = yield* Timer.stop(existing, stoppedAt);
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
        if (!TimeRecord.isTimeEntry(stopped)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(stopped.id, existing.id);
        assert.deepStrictEqual(stopped.startedAt, existing.startedAt);
        assert.deepStrictEqual(stopped.stoppedAt, stoppedAt);
        assert.strictEqual(repeated, stopped);
        assert.instanceOf(outsideScope, RepositoryError);
      })
    );

    it.effect("updates only a Time Entry inside the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.Schema.makeEffect({
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const { repository } = harness;
        const updatedTimeEntry = yield* TimeEntry.update(timeEntry, {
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
        if (!TimeRecord.isTimeEntry(updated)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(updated.projectId, projectId);
        assert.deepStrictEqual(updated.startedAt, timeEntry.startedAt);
        assert.deepStrictEqual(updated.stoppedAt, timeEntry.stoppedAt);
        assert.instanceOf(outsideScope, RepositoryError);
      })
    );

    it.effect("inserts a Time Entry while a Timer is running", () =>
      Effect.gen(function* () {
        const timeEntry = yield* TimeEntry.Schema.makeEffect({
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
        const timeEntry = yield* TimeEntry.Schema.makeEffect({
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
        const afterDelete = yield* repository
          .get({ scope, timeRecordId: timeEntry.id })
          .pipe(Effect.flip);
        assert.instanceOf(outsideScope, RepositoryError);
        assert.strictEqual(deleted, timeEntry);
        assert.strictEqual(deletedTimer, existing);
        assert.instanceOf(afterDelete, TimeRecordNotFoundError);
      })
    );
  });
};
