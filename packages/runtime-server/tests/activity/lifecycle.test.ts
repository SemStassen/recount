import { describe, expect, it } from "@effect/vitest";
import { Database, activitiesTable } from "@recount/db";
import {
  Activity,
  ActivityName,
  ActivityNotFoundError,
  ActivityOperations,
} from "@recount/domain/activity";
import { ActivityId, generateUUID } from "@recount/kernel";
import { Effect } from "effect";
import { TestClock } from "effect/testing";

import { ActivityQueries } from "../../src/capabilities/activity/activity-queries.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedActivity } from "../seed/activity.ts";
import { seedWorkspaceMember } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    owner: yield* seedWorkspaceMember({ workspace, role: "owner" }),
    design: yield* seedActivity({ workspace, name: "Design" }),
    foreign: yield* seedActivity({
      workspace: otherWorkspace,
      name: "Foreign",
    }),
  };
});

describe("activity lifecycle and workspace isolation", () => {
  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived activities in reads",
    () =>
      Effect.gen(function* () {
        const { owner, design } = yield* setup;

        yield* Effect.gen(function* () {
          const activityOperations = yield* ActivityOperations;
          const activityQueries = yield* ActivityQueries;

          const archived = yield* activityOperations.archive(design.id);

          expect(archived.archivedAt).not.toBeNull();

          yield* TestClock.adjust("1 minute");

          const repeated = yield* activityOperations.archive(design.id);

          expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
          expect(
            (yield* activityQueries.getById(design.id)).archivedAt
          ).toStrictEqual(archived.archivedAt);
          expect(
            (yield* activityQueries.list).map((entry) => entry.id)
          ).toStrictEqual([design.id]);

          const unarchived = yield* activityOperations.unarchive(design.id);

          expect(unarchived.archivedAt).toBeNull();
          expect(
            (yield* activityQueries.getById(design.id)).archivedAt
          ).toBeNull();
          expect(
            (yield* activityOperations.unarchive(design.id)).archivedAt
          ).toBeNull();
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { owner, design } = yield* setup;

        yield* Effect.gen(function* () {
          const activityOperations = yield* ActivityOperations;
          const activityQueries = yield* ActivityQueries;

          const created = yield* activityOperations.create(
            Activity.make({
              id: ActivityId.make(generateUUID()),
              name: ActivityName.make("Research"),
            })
          );

          expect(yield* activityQueries.getById(created.id)).toStrictEqual(
            created
          );

          const renamed = yield* activityOperations.update(created.id, {
            name: ActivityName.make("Development"),
          });

          expect(renamed.name).toBe("Development");
          expect(yield* activityQueries.getById(created.id)).toStrictEqual(
            renamed
          );
          expect(
            yield* activityOperations.update(created.id, {})
          ).toStrictEqual(renamed);
          yield* activityOperations.delete(created.id);
          expect(
            (yield* activityQueries.list).map((entry) => entry.id)
          ).toStrictEqual([design.id]);
          expect(
            yield* activityQueries.getById(created.id).pipe(Effect.flip)
          ).toStrictEqual(
            new ActivityNotFoundError({ activityId: created.id })
          );
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "isolates reads and mutations from foreign-workspace and missing activities",
    () =>
      Effect.gen(function* () {
        const { owner, design, foreign } = yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const activityOperations = yield* ActivityOperations;
          const activityQueries = yield* ActivityQueries;
          const missingId = ActivityId.make(generateUUID());

          expect(
            (yield* activityQueries.list).map((entry) => entry.id)
          ).toStrictEqual([design.id]);

          for (const id of [foreign.id, missingId]) {
            const expected = new ActivityNotFoundError({ activityId: id });
            expect(
              yield* activityQueries.getById(id).pipe(Effect.flip)
            ).toStrictEqual(expected);
            expect(
              yield* activityOperations
                .update(id, { name: ActivityName.make("Changed") })
                .pipe(Effect.flip)
            ).toStrictEqual(expected);
            expect(
              yield* activityOperations.archive(id).pipe(Effect.flip)
            ).toStrictEqual(expected);
            expect(
              yield* activityOperations.unarchive(id).pipe(Effect.flip)
            ).toStrictEqual(expected);
            expect(
              yield* activityOperations.delete(id).pipe(Effect.flip)
            ).toStrictEqual(expected);
          }

          const rows = yield* database.drizzle
            .select()
            .from(activitiesTable)
            .execute();

          expect(rows.map((row) => row.id).toSorted()).toStrictEqual(
            [design.id, foreign.id].toSorted()
          );
          expect(rows.find((row) => row.id === foreign.id)).toMatchObject({
            name: "Foreign",
            archivedAt: null,
          });
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
