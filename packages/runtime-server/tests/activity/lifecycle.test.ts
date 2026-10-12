import { describe, expect, it } from "@effect/vitest";
import { Database, activitiesTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { ActivityId, generateUUID } from "@recount/kernel";
import {
  Activity,
  ActivityName,
  ActivityNotFoundError,
} from "@recount/modules/activity";
import { ActivityOperations } from "@recount/modules/activity/composition";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";

import { ActivityLookupRepositoryLayer } from "../../src/modules/activity/activity-lookup-repository.ts";
import { ActivityQueries } from "../../src/modules/activity/activity-queries.ts";
import { ActivityRepositoryLayer } from "../../src/modules/activity/activity-repository.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspace = makeWorkspaceFixture();

const otherWorkspace = makeWorkspaceFixture();

const member = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture(),
  role: "owner",
});

const harness = makeRuntimeTestHarness({
  database: pgliteDatabaseLayer,
  workspaces: [{ workspace, members: [member] }, { workspace: otherWorkspace }],
  services: Layer.mergeAll(
    ActivityOperations.layer,
    ActivityQueries.layer
  ).pipe(
    Layer.provide(
      Layer.mergeAll(ActivityRepositoryLayer, ActivityLookupRepositoryLayer)
    )
  ),
});

const setup = Effect.gen(function* () {
  const database = yield* Database;
  const activities = yield* ActivityOperations;

  const activity = yield* activities.create(
    Activity.make({
      id: ActivityId.make(generateUUID()),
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
        expect(activity.archivedAt).toBeNull();

        const archived = yield* activities.archive(activity.id);

        expect(archived.archivedAt).not.toBeNull();

        yield* TestClock.adjust("1 minute");

        const repeated = yield* activities.archive(activity.id);

        expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
        expect((yield* queries.get(activity.id)).archivedAt).toStrictEqual(
          archived.archivedAt
        );
        expect((yield* queries.list).map((entry) => entry.id)).toStrictEqual([
          activity.id,
        ]);

        const unarchived = yield* activities.unarchive(activity.id);

        expect(unarchived.archivedAt).toBeNull();
        expect((yield* queries.get(activity.id)).archivedAt).toBeNull();
        expect(
          (yield* activities.unarchive(activity.id)).archivedAt
        ).toBeNull();
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { activities, activity } = yield* setup;
        const queries = yield* ActivityQueries;

        const renamed = yield* activities.update(activity.id, {
          name: ActivityName.make("Development"),
        });

        expect(renamed.name).toBe("Development");
        expect(yield* queries.get(activity.id)).toStrictEqual(renamed);
        expect(yield* activities.update(activity.id, {})).toStrictEqual(
          renamed
        );
        yield* activities.delete(activity.id);
        expect(yield* queries.list).toStrictEqual([]);
        expect(yield* queries.get(activity.id).pipe(Effect.flip)).toStrictEqual(
          new ActivityNotFoundError({ activityId: activity.id })
        );
      }).pipe(harness.as(member), Effect.provide(harness.layer))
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
            workspaceId: otherWorkspace.id,
            name: "Foreign",
          })
          .execute();
        expect((yield* queries.list).map((entry) => entry.id)).toStrictEqual([
          activity.id,
        ]);

        for (const id of [foreignId, missingId]) {
          const expected = new ActivityNotFoundError({ activityId: id });
          expect(yield* queries.get(id).pipe(Effect.flip)).toStrictEqual(
            expected
          );
          expect(
            yield* activities
              .update(id, { name: ActivityName.make("Changed") })
              .pipe(Effect.flip)
          ).toStrictEqual(expected);
          expect(yield* activities.archive(id).pipe(Effect.flip)).toStrictEqual(
            expected
          );
          expect(
            yield* activities.unarchive(id).pipe(Effect.flip)
          ).toStrictEqual(expected);
          expect(yield* activities.delete(id).pipe(Effect.flip)).toStrictEqual(
            expected
          );
        }

        const rows = yield* database.drizzle
          .select()
          .from(activitiesTable)
          .execute();

        expect(rows).toHaveLength(2);
        const foreign = rows.find((row) => row.id === foreignId);
        expect(foreign?.name).toBe("Foreign");
        expect(foreign?.archivedAt).toBeNull();
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );
});
