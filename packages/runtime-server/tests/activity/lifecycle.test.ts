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
    ownerMember: yield* seedWorkspaceMember({ workspace, role: "owner" }),
    workspaceActivity: yield* seedActivity({ workspace, name: "Activity" }),
    otherWorkspaceActivity: yield* seedActivity({
      workspace: otherWorkspace,
      name: "Other workspace activity",
    }),
  };
});

describe("activity lifecycle and workspace isolation", () => {
  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived activities in reads",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity } = yield* setup;

        yield* Effect.gen(function* () {
          const activityOperations = yield* ActivityOperations;
          const activityQueries = yield* ActivityQueries;

          const archived = yield* activityOperations.archive(
            workspaceActivity.id
          );

          expect(archived.archivedAt).not.toBeNull();

          yield* TestClock.adjust("1 minute");

          const repeated = yield* activityOperations.archive(
            workspaceActivity.id
          );

          expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
          expect(
            (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
          ).toStrictEqual(archived.archivedAt);
          expect(
            (yield* activityQueries.list).map((entry) => entry.id)
          ).toStrictEqual([workspaceActivity.id]);

          const unarchived = yield* activityOperations.unarchive(
            workspaceActivity.id
          );

          expect(unarchived.archivedAt).toBeNull();
          expect(
            (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
          ).toBeNull();
          expect(
            (yield* activityOperations.unarchive(workspaceActivity.id))
              .archivedAt
          ).toBeNull();
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity } = yield* setup;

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
          ).toStrictEqual([workspaceActivity.id]);
          expect(
            yield* activityQueries.getById(created.id).pipe(Effect.flip)
          ).toStrictEqual(
            new ActivityNotFoundError({ activityId: created.id })
          );
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "isolates reads and mutations from other-Workspace and missing activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity, otherWorkspaceActivity } =
          yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const activityOperations = yield* ActivityOperations;
          const activityQueries = yield* ActivityQueries;
          const missingId = ActivityId.make(generateUUID());

          expect(
            (yield* activityQueries.list).map((entry) => entry.id)
          ).toStrictEqual([workspaceActivity.id]);

          for (const id of [otherWorkspaceActivity.id, missingId]) {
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
            [workspaceActivity.id, otherWorkspaceActivity.id].toSorted()
          );
          expect(
            rows.find((row) => row.id === otherWorkspaceActivity.id)
          ).toMatchObject({
            name: "Other workspace activity",
            archivedAt: null,
          });
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
