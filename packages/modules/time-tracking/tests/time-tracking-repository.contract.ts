import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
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
import { DateTime, Effect, Option, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const makeTimeEntry = (input: Omit<TimeEntry.Type, "_tag">) =>
  decode(TimeEntry.Schema)({ _tag: "TimeEntry", ...input });
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-300000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-300000000002"
);
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-300000000003"
);
const scope = { workspaceId, workspaceMemberId };
const otherWorkspaceScope = {
  workspaceId: otherWorkspaceId,
  workspaceMemberId,
};
const otherWorkspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-300000000007"
);
const otherMemberScope = {
  workspaceId,
  workspaceMemberId: otherWorkspaceMemberId,
};
const timeRecordId = decode(TimeRecordId)(
  "01890f47-7c00-7000-8000-300000000004"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-300000000006");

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
        const repository = TimeTrackingRepository.of(harness.repository);
        const found = yield* repository.get({
          scope,
          timeRecordId,
        });
        const outsideScope = yield* repository
          .get({
            scope: otherWorkspaceScope,
            timeRecordId,
          })
          .pipe(Effect.result);
        const outsideMember = yield* repository
          .get({
            scope: otherMemberScope,
            timeRecordId,
          })
          .pipe(Effect.result);

        assert.strictEqual(found, existing);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, TimeRecordNotFoundError);
        }
        assert.isTrue(Result.isFailure(outsideMember));
        if (Result.isFailure(outsideMember)) {
          assert.instanceOf(outsideMember.failure, TimeRecordNotFoundError);
        }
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
        const repository = TimeTrackingRepository.of(harness.repository);
        const duplicate = yield* repository
          .insert({ scope, timeRecord: existing })
          .pipe(Effect.result);
        const foreign = Timer.Schema.make({
          id: decode(TimeRecordId)("01890f47-7c00-7000-8000-300000000005"),
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideOwnership = yield* repository
          .insert({ scope, timeRecord: foreign })
          .pipe(Effect.result);
        const foreignMember = Timer.Schema.make({
          id: decode(TimeRecordId)("01890f47-7c00-7000-8000-300000000008"),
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
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(duplicate));
        if (Result.isFailure(duplicate)) {
          assert.instanceOf(duplicate.failure, RepositoryError);
        }
        assert.isTrue(Result.isFailure(outsideOwnership));
        if (Result.isFailure(outsideOwnership)) {
          assert.instanceOf(outsideOwnership.failure, RepositoryError);
        }
        assert.isTrue(Result.isFailure(outsideMemberOwnership));
        if (Result.isFailure(outsideMemberOwnership)) {
          assert.instanceOf(outsideMemberOwnership.failure, RepositoryError);
        }
      })
    );

    it.effect("finds only the Timer in the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = makeTimeEntry({
          id: decode(TimeRecordId)("01890f47-7c00-7000-8000-300000000009"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: existing.startedAt,
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry, existing]);
        const repository = TimeTrackingRepository.of(harness.repository);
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
        const repository = TimeTrackingRepository.of(harness.repository);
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
          .pipe(Effect.result);

        assert.strictEqual(stopped._tag, "TimeEntry");
        if (!TimeRecord.isTimeEntry(stopped)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(stopped.id, existing.id);
        assert.deepStrictEqual(stopped.startedAt, existing.startedAt);
        assert.deepStrictEqual(stopped.stoppedAt, stoppedAt);
        assert.strictEqual(repeated, stopped);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, RepositoryError);
        }
      })
    );

    it.effect("updates only a Time Entry inside the requested scope", () =>
      Effect.gen(function* () {
        const timeEntry = makeTimeEntry({
          id: timeRecordId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([timeEntry]);
        const repository = TimeTrackingRepository.of(harness.repository);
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
          .pipe(Effect.result);

        assert.strictEqual(updated._tag, "TimeEntry");
        if (!TimeRecord.isTimeEntry(updated)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(updated.projectId, projectId);
        assert.deepStrictEqual(updated.startedAt, timeEntry.startedAt);
        assert.deepStrictEqual(updated.stoppedAt, timeEntry.stoppedAt);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, RepositoryError);
        }
      })
    );

    it.effect("inserts a Time Entry while a Timer is running", () =>
      Effect.gen(function* () {
        const timeEntry = makeTimeEntry({
          id: decode(TimeRecordId)("01890f47-7c00-7000-8000-300000000011"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-19T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-19T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing]);
        const repository = TimeTrackingRepository.of(harness.repository);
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
        const timeEntry = makeTimeEntry({
          id: decode(TimeRecordId)("01890f47-7c00-7000-8000-300000000012"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing, timeEntry]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const outsideScope = yield* repository
          .delete({
            scope: otherMemberScope,
            timeRecord: timeEntry,
          })
          .pipe(Effect.result);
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
          .pipe(Effect.result);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, RepositoryError);
        }
        assert.strictEqual(deleted, timeEntry);
        assert.strictEqual(deletedTimer, existing);
        assert.isTrue(Result.isFailure(afterDelete));
        if (Result.isFailure(afterDelete)) {
          assert.instanceOf(afterDelete.failure, TimeRecordNotFoundError);
        }
      })
    );
  });
};
