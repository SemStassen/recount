import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
  RepositoryError,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import type { TrackedTime } from "@recount/time-tracking";
import {
  TimeEntry,
  Timer,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
  TimerAlreadyRunningError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { DateTime, Effect, Option, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const makeTimeEntry = (input: Omit<TimeEntry, "_tag">) =>
  decode(TimeEntry.schema)({ _tag: "TimeEntry", ...input });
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
const trackedTimeId = decode(TrackedTimeId)(
  "01890f47-7c00-7000-8000-300000000004"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-300000000006");

export interface TimeTrackingRepositoryHarness {
  readonly repository: TimeTrackingRepository["Service"];
}

export type MakeTimeTrackingRepositoryHarness = (
  initial: ReadonlyArray<TrackedTime>
) => Effect.Effect<TimeTrackingRepositoryHarness>;

const existing = Timer.make({
  id: trackedTimeId,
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
          trackedTimeId,
        });
        const outsideScope = yield* repository
          .get({
            scope: otherWorkspaceScope,
            trackedTimeId,
          })
          .pipe(Effect.result);
        const outsideMember = yield* repository
          .get({
            scope: otherMemberScope,
            trackedTimeId,
          })
          .pipe(Effect.result);

        assert.strictEqual(found, existing);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, TrackedTimeNotFoundError);
        }
        assert.isTrue(Result.isFailure(outsideMember));
        if (Result.isFailure(outsideMember)) {
          assert.instanceOf(outsideMember.failure, TrackedTimeNotFoundError);
        }
      })
    );

    it.effect("enforces global identity and explicit ownership on insert", () =>
      Effect.gen(function* () {
        const existingOutsideScope = Timer.make({
          id: existing.id,
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const harness = yield* makeHarness([existingOutsideScope]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const duplicate = yield* repository
          .insertTimer({ scope, timer: existing })
          .pipe(Effect.result);
        const foreign = Timer.make({
          id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000005"),
          workspaceId: otherWorkspaceId,
          workspaceMemberId: existing.workspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideOwnership = yield* repository
          .insertTimer({ scope, timer: foreign })
          .pipe(Effect.result);
        const foreignMember = Timer.make({
          id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000008"),
          workspaceId: existing.workspaceId,
          workspaceMemberId: otherWorkspaceMemberId,
          projectId: existing.projectId,
          startedAt: existing.startedAt,
        });
        const outsideMemberOwnership = yield* repository
          .insertTimer({
            scope,
            timer: foreignMember,
          })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(duplicate));
        if (Result.isFailure(duplicate)) {
          assert.instanceOf(duplicate.failure, TrackedTimeAlreadyExistsError);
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

    it.effect(
      "finds only the running Tracked Time in the requested scope",
      () =>
        Effect.gen(function* () {
          const completed = makeTimeEntry({
            id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000009"),
            workspaceId,
            workspaceMemberId,
            projectId: null,
            startedAt: existing.startedAt,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
          });
          const harness = yield* makeHarness([completed, existing]);
          const repository = TimeTrackingRepository.of(harness.repository);
          const running = yield* repository.findRunning({
            scope,
          });
          const outsideScope = yield* repository.findRunning({
            scope: otherWorkspaceScope,
          });

          assert.deepStrictEqual(running, Option.some(existing));
          assert.deepStrictEqual(outsideScope, Option.none());
        })
    );

    it.effect("rejects a second running Timer for one Workspace Member", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([existing]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const secondTimer = Timer.make({
          id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000010"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const result = yield* repository
          .insertTimer({ scope, timer: secondTimer })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, TimerAlreadyRunningError);
        }
      })
    );

    it.effect("completes a Timer without changing its identity", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([existing]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
        const timeEntry = yield* TimeEntry.complete(existing, stoppedAt);
        const completed = yield* repository.completeTimer({
          scope,
          timeEntry,
        });
        const repeated = yield* repository.completeTimer({
          scope,
          timeEntry,
        });
        const outsideScope = yield* repository
          .completeTimer({
            scope: otherWorkspaceScope,
            timeEntry,
          })
          .pipe(Effect.result);

        assert.strictEqual(completed._tag, "TimeEntry");
        assert.strictEqual(completed.id, existing.id);
        assert.deepStrictEqual(completed.startedAt, existing.startedAt);
        assert.deepStrictEqual(completed.stoppedAt, stoppedAt);
        assert.strictEqual(repeated, completed);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, TrackedTimeNotFoundError);
        }
      })
    );

    it.effect("updates only a Time Entry inside the requested scope", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: trackedTimeId,
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([completed]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const updated = yield* repository.updateTimeEntry({
          scope,
          trackedTimeId,
          patch: TimeEntry.patch.make({ projectId }),
        });
        const outsideScope = yield* repository
          .updateTimeEntry({
            scope: otherWorkspaceScope,
            trackedTimeId,
            patch: TimeEntry.patch.make({ projectId: null }),
          })
          .pipe(Effect.result);

        assert.strictEqual(updated._tag, "TimeEntry");
        assert.strictEqual(updated.projectId, projectId);
        assert.deepStrictEqual(updated.startedAt, completed.startedAt);
        assert.deepStrictEqual(updated.stoppedAt, completed.stoppedAt);
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, TrackedTimeNotFoundError);
        }
      })
    );

    it.effect("inserts a Time Entry while a Timer is running", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000011"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-19T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-19T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const inserted = yield* repository.insertTimeEntry({
          scope,
          timeEntry: completed,
        });

        assert.strictEqual(inserted, completed);
        assert.strictEqual(inserted._tag, "TimeEntry");
      })
    );

    it.effect("deletes only a scoped Time Entry and rejects a Timer", () =>
      Effect.gen(function* () {
        const completed = makeTimeEntry({
          id: decode(TrackedTimeId)("01890f47-7c00-7000-8000-300000000012"),
          workspaceId,
          workspaceMemberId,
          projectId: null,
          startedAt: DateTime.makeUnsafe("2026-07-20T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-07-20T10:00:00Z"),
        });
        const harness = yield* makeHarness([existing, completed]);
        const repository = TimeTrackingRepository.of(harness.repository);
        const timerDeletion = yield* repository
          .deleteTimeEntry({ scope, trackedTimeId })
          .pipe(Effect.result);
        const outsideScope = yield* repository
          .deleteTimeEntry({
            scope: otherMemberScope,
            trackedTimeId: completed.id,
          })
          .pipe(Effect.result);
        const deleted = yield* repository.deleteTimeEntry({
          scope,
          trackedTimeId: completed.id,
        });
        const afterDelete = yield* repository
          .get({ scope, trackedTimeId: completed.id })
          .pipe(Effect.result);
        const timerAfterDelete = yield* repository.get({
          scope,
          trackedTimeId,
        });

        assert.isTrue(Result.isFailure(timerDeletion));
        if (Result.isFailure(timerDeletion)) {
          assert.instanceOf(timerDeletion.failure, RepositoryError);
        }
        assert.isTrue(Result.isFailure(outsideScope));
        if (Result.isFailure(outsideScope)) {
          assert.instanceOf(outsideScope.failure, TrackedTimeNotFoundError);
        }
        assert.strictEqual(deleted, completed);
        assert.strictEqual(timerAfterDelete, existing);
        assert.isTrue(Result.isFailure(afterDelete));
        if (Result.isFailure(afterDelete)) {
          assert.instanceOf(afterDelete.failure, TrackedTimeNotFoundError);
        }
      })
    );
  });
};
