import { assert, describe, it } from "@effect/vitest";
import { Database, activitiesTable, workspacesTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/testing/pglite";
import {
  ActivityId,
  WorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
  generateUUID,
} from "@recount/kernel";
import {
  ArchiveActivityCommand,
  ActivityName,
  ActivityNotFoundError,
  CreateActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
  DeleteActivityCommand,
} from "@recount/modules/activity";
import { ActivityCommandHandlers } from "@recount/modules/activity/composition";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";

import { ActivityQueries } from "../../src/modules/activity/activity-queries.ts";
import { ActivityRepositoryLayer } from "../../src/modules/activity/activity-repository.ts";

const workspaceId = WorkspaceId.make(generateUUID());

const otherWorkspaceId = WorkspaceId.make(generateUUID());

const workspaceLayer = Layer.succeed(
  WorkspaceActor,
  WorkspaceActor.of({
    workspaceId,
    workspaceMemberId: WorkspaceMemberId.make(generateUUID()),
    role: "owner",
  })
);

const testLayer = Layer.mergeAll(
  ActivityCommandHandlers.layer,
  ActivityQueries.layer
).pipe(
  Layer.provide(ActivityRepositoryLayer),
  Layer.provide(workspaceLayer),
  Layer.provideMerge(pgliteDatabaseLayer())
);

const setup = Effect.gen(function* () {
  const database = yield* Database;
  yield* database.drizzle
    .insert(workspacesTable)
    .values([
      { id: workspaceId, name: "Our workspace", slug: "ours" },
      { id: otherWorkspaceId, name: "Other workspace", slug: "theirs" },
    ])
    .execute();
  const activities = yield* ActivityCommandHandlers;

  const activity = yield* activities.create(
    yield* CreateActivityCommand.makeEffect({
      name: ActivityName.make("Design"),
    })
  );

  return { database, activities, activity };
});

describe("activity lifecycle and workspace isolation", () => {
  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived activities in reads",
    () =>
      Effect.gen(function* () {
        const { activities, activity } = yield* setup;
        const queries = yield* ActivityQueries;
        assert.isNull(activity.archivedAt);

        const archived = yield* activities.archive(
          yield* ArchiveActivityCommand.makeEffect({ id: activity.id })
        );

        assert.isNotNull(archived.archivedAt);

        yield* TestClock.adjust("1 minute");

        const repeated = yield* activities.archive(
          yield* ArchiveActivityCommand.makeEffect({ id: activity.id })
        );

        assert.deepStrictEqual(repeated.archivedAt, archived.archivedAt);
        assert.deepStrictEqual(
          (yield* queries.get(activity.id)).archivedAt,
          archived.archivedAt
        );
        assert.deepStrictEqual(
          (yield* queries.list()).map((entry) => entry.id),
          [activity.id]
        );

        const unarchived = yield* activities.unarchive(
          yield* UnarchiveActivityCommand.makeEffect({ id: activity.id })
        );

        assert.isNull(unarchived.archivedAt);
        assert.isNull((yield* queries.get(activity.id)).archivedAt);
        assert.isNull(
          (yield* activities.unarchive(
            yield* UnarchiveActivityCommand.makeEffect({ id: activity.id })
          )).archivedAt
        );
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { activities, activity } = yield* setup;
        const queries = yield* ActivityQueries;

        const renamed = yield* activities.update(
          yield* UpdateActivityCommand.makeEffect({
            id: activity.id,
            patch: { name: ActivityName.make("Development") },
          })
        );

        assert.strictEqual(renamed.name, "Development");
        assert.deepStrictEqual(yield* queries.get(activity.id), renamed);
        assert.deepStrictEqual(
          yield* activities.update(
            yield* UpdateActivityCommand.makeEffect({
              id: activity.id,
              patch: {},
            })
          ),
          renamed
        );
        yield* activities.delete(
          yield* DeleteActivityCommand.makeEffect({ id: activity.id })
        );
        assert.deepStrictEqual(yield* queries.list(), []);
        assert.deepStrictEqual(
          yield* queries.get(activity.id).pipe(Effect.flip),
          new ActivityNotFoundError({ activityId: activity.id })
        );
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "isolates reads and mutations from foreign-workspace and missing activities",
    () =>
      Effect.gen(function* () {
        const { database, activities, activity } = yield* setup;
        const queries = yield* ActivityQueries;
        const foreignId = ActivityId.make(generateUUID());
        const missingId = ActivityId.make(generateUUID());
        yield* database.drizzle
          .insert(activitiesTable)
          .values({
            id: foreignId,
            workspaceId: otherWorkspaceId,
            name: "Foreign",
          })
          .execute();
        assert.deepStrictEqual(
          (yield* queries.list()).map((entry) => entry.id),
          [activity.id]
        );

        for (const id of [foreignId, missingId]) {
          const expected = new ActivityNotFoundError({ activityId: id });
          assert.deepStrictEqual(
            yield* queries.get(id).pipe(Effect.flip),
            expected
          );
          assert.deepStrictEqual(
            yield* activities
              .update(
                yield* UpdateActivityCommand.makeEffect({
                  id,
                  patch: { name: ActivityName.make("Changed") },
                })
              )
              .pipe(Effect.flip),
            expected
          );
          assert.deepStrictEqual(
            yield* activities
              .archive(yield* ArchiveActivityCommand.makeEffect({ id }))
              .pipe(Effect.flip),
            expected
          );
          assert.deepStrictEqual(
            yield* activities
              .unarchive(yield* UnarchiveActivityCommand.makeEffect({ id }))
              .pipe(Effect.flip),
            expected
          );
          assert.deepStrictEqual(
            yield* activities
              .delete(yield* DeleteActivityCommand.makeEffect({ id }))
              .pipe(Effect.flip),
            expected
          );
        }

        const rows = yield* database.drizzle
          .select()
          .from(activitiesTable)
          .execute();

        assert.lengthOf(rows, 2);
        const foreign = rows.find((row) => row.id === foreignId);
        assert.strictEqual(foreign?.name, "Foreign");
        assert.isNull(foreign?.archivedAt);
      }).pipe(Effect.provide(testLayer))
  );
});
