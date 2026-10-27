import { describe, expect, it } from "@effect/vitest";
import { Database, activitiesTable } from "@recount/db";
import {
  Activity,
  ActivityInUseError,
  ActivityName,
  ActivityNotFoundError,
  ActivityOperations,
} from "@recount/domain/activity";
import { ActivityId, generateUUID } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedActivity } from "../../seed/activity.ts";
import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ActivityQueries } from "../../src/capabilities/activity/activity-queries.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    workspace,
    ownerMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
    workspaceActivity: yield* seedActivity({ workspace }),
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

        const activityOperations = yield* ActivityOperations.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

        const firstArchivedAt = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

        const archived = yield* activityOperations.archive(
          workspaceActivity.id,
          firstArchivedAt
        );

        expect(archived.archivedAt).toStrictEqual(firstArchivedAt);

        const repeated = yield* activityOperations.archive(
          workspaceActivity.id,
          DateTime.makeUnsafe("2026-10-02T09:00:00Z")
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
          (yield* activityOperations.unarchive(workspaceActivity.id)).archivedAt
        ).toBeNull();
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity } = yield* setup;

        const activityOperations = yield* ActivityOperations.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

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
        expect(yield* activityOperations.update(created.id, {})).toStrictEqual(
          renamed
        );
        yield* activityOperations.delete(created.id);
        expect(
          (yield* activityQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceActivity.id]);
        expect(
          yield* activityQueries.getById(created.id).pipe(Effect.flip)
        ).toStrictEqual(new ActivityNotFoundError({ activityId: created.id }));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "isolates reads and mutations from other-Workspace and missing activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity, otherWorkspaceActivity } =
          yield* setup;

        const database = yield* Database;

        const activityOperations = yield* ActivityOperations.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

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
            yield* activityOperations
              .archive(id, DateTime.makeUnsafe("2026-10-01T09:00:00Z"))
              .pipe(Effect.flip)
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
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect("deletes only activities without time entries", () =>
    Effect.gen(function* () {
      const { workspace, ownerMember, workspaceActivity } = yield* setup;

      const activityOperations = yield* ActivityOperations.pipe(
        asMember(ownerMember)
      );

      const activityQueries = yield* ActivityQueries.pipe(
        asMember(ownerMember)
      );

      const unusedActivity = yield* seedActivity({ workspace, name: "Unused" });

      yield* seedCompletedTimeEntry({
        member: ownerMember,
        activity: workspaceActivity,
        startedAt: DateTime.makeUnsafe("2026-10-08T09:00:00Z"),
        stoppedAt: DateTime.makeUnsafe("2026-10-08T10:00:00Z"),
      });

      expect(
        yield* activityOperations.delete(workspaceActivity.id).pipe(Effect.flip)
      ).toStrictEqual(
        new ActivityInUseError({ activityId: workspaceActivity.id })
      );

      yield* activityOperations.delete(unusedActivity.id);

      expect(
        (yield* activityQueries.list).map((activity) => activity.id)
      ).toStrictEqual([workspaceActivity.id]);
    }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
