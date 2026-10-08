import { assert, describe, it } from "@effect/vitest";
import {
  Database,
  projectsTable,
  timeEntriesTable,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
} from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/testing/pglite";
import {
  generateUUID,
  ProjectId,
  TimeEntryId,
  WorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { ProjectNotFoundError } from "@recount/modules/project";
import { TimeTrackingOperations } from "@recount/modules/time-tracking";
import { DateTime, Effect, Layer } from "effect";

import { ActivityRepositoryLayer } from "../../src/modules/activity/activity-repository.ts";
import { ProjectRepositoryLayer } from "../../src/modules/project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "../../src/modules/time-tracking/time-entry-repository.ts";

const workspaceId = WorkspaceId.make(generateUUID());

const otherWorkspaceId = WorkspaceId.make(generateUUID());

const workspaceMemberId = WorkspaceMemberId.make(generateUUID());

const localProjectId = ProjectId.make(generateUUID());

const foreignProjectId = ProjectId.make(generateUUID());

const missingProjectId = ProjectId.make(generateUUID());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const testLayer = TimeTrackingOperations.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActivityRepositoryLayer,
      ProjectRepositoryLayer,
      TimeEntryRepositoryLayer
    )
  ),
  Layer.provide(
    Layer.succeed(
      WorkspaceActor,
      WorkspaceActor.of({
        workspaceId,
        workspaceMemberId,
        role: "member",
      })
    )
  ),
  Layer.provideMerge(pgliteDatabaseLayer())
);

const setup = Effect.gen(function* () {
  const database = yield* Database;
  const userId = generateUUID();

  yield* database.drizzle
    .insert(usersTable)
    .values({
      id: userId,
      fullName: "Alice",
      email: "alice@example.com",
    })
    .execute();
  yield* database.drizzle
    .insert(workspacesTable)
    .values([
      { id: workspaceId, name: "Our workspace", slug: "ours" },
      { id: otherWorkspaceId, name: "Other workspace", slug: "theirs" },
    ])
    .execute();
  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({
      id: workspaceMemberId,
      userId,
      workspaceId,
      username: "alice",
    })
    .execute();
  yield* database.drizzle
    .insert(projectsTable)
    .values([
      { id: localProjectId, workspaceId, name: "Local" },
      { id: foreignProjectId, workspaceId: otherWorkspaceId, name: "Foreign" },
    ])
    .execute();

  return { database, operations: yield* TimeTrackingOperations };
});

describe("time-tracking project assignment", () => {
  it.effect(
    "rejects missing and foreign projects before starting a timer",
    () =>
      Effect.gen(function* () {
        const { database, operations } = yield* setup;

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* operations
            .startTimer({
              id: TimeEntryId.make(generateUUID()),
              projectId,
              activityId: null,
              startedAt,
            })
            .pipe(Effect.flip);

          assert.deepStrictEqual(
            error,
            new ProjectNotFoundError({ projectId })
          );
        }

        assert.lengthOf(
          yield* database.drizzle.select().from(timeEntriesTable).execute(),
          0
        );

        const timer = yield* operations.startTimer({
          id: TimeEntryId.make(generateUUID()),
          projectId: localProjectId,
          activityId: null,
          startedAt,
        });

        assert.strictEqual(timer.projectId, localProjectId);
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { database, operations } = yield* setup;

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* operations
            .createCompletedTimeEntry({
              id: TimeEntryId.make(generateUUID()),
              projectId,
              activityId: null,
              startedAt,
              stoppedAt,
            })
            .pipe(Effect.flip);

          assert.deepStrictEqual(
            error,
            new ProjectNotFoundError({ projectId })
          );
        }

        assert.lengthOf(
          yield* database.drizzle.select().from(timeEntriesTable).execute(),
          0
        );

        for (const projectId of [localProjectId, null]) {
          const entry = yield* operations.createCompletedTimeEntry({
            id: TimeEntryId.make(generateUUID()),
            projectId,
            activityId: null,
            startedAt,
            stoppedAt,
          });

          assert.strictEqual(entry.projectId, projectId);
        }
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const { database, operations } = yield* setup;

        const entry = yield* operations.createCompletedTimeEntry({
          id: TimeEntryId.make(generateUUID()),
          projectId: null,
          activityId: null,
          startedAt,
          stoppedAt,
        });

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* operations
            .updateCompletedTimeEntry(entry.id, { projectId })
            .pipe(Effect.flip);

          assert.deepStrictEqual(
            error,
            new ProjectNotFoundError({ projectId })
          );
        }

        const [persisted] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        assert.isNull(persisted?.projectId);

        const assigned = yield* operations.updateCompletedTimeEntry(entry.id, {
          projectId: localProjectId,
        });

        assert.strictEqual(assigned.projectId, localProjectId);
        assert.deepStrictEqual(
          yield* operations.updateCompletedTimeEntry(entry.id, {}),
          assigned
        );
        assert.isNull(
          (yield* operations.updateCompletedTimeEntry(entry.id, {
            projectId: null,
          })).projectId
        );
      }).pipe(Effect.provide(testLayer))
  );
});
