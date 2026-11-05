import { describe, expect, it } from "@effect/vitest";
import { Database, activitiesTable } from "@recount/db";
import { asDatabaseOwner } from "@recount/db/tests/harness/database-owner";
import {
  ActivityInUseError,
  ActivityName,
  ActivityNotFoundError,
  CreateActivityCommand,
  ArchiveActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "@recount/domain/activity";
import {
  ActivityNotAssignableError,
  StartTimerCommand,
} from "@recount/domain/time-tracking";
import { ActivityId, generateUuid, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedActivity } from "../../seed/activity.ts";
import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ActivityQueries } from "../../src/capabilities/activity/activity-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

        const firstArchivedAt = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

        yield* commandDispatcher.dispatch(
          ArchiveActivityCommand.make({
            input: {
              id: workspaceActivity.id,
              archivedAt: firstArchivedAt,
            },
          })
        );

        expect(
          (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
        ).toStrictEqual(firstArchivedAt);

        yield* commandDispatcher.dispatch(
          ArchiveActivityCommand.make({
            input: {
              id: workspaceActivity.id,
              archivedAt: DateTime.makeUnsafe("2026-10-02T09:00:00Z"),
            },
          })
        );

        expect(
          (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
        ).toStrictEqual(firstArchivedAt);
        expect(
          (yield* activityQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceActivity.id]);

        yield* commandDispatcher.dispatch(
          UnarchiveActivityCommand.make({
            input: {
              id: workspaceActivity.id,
            },
          })
        );

        expect(
          (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
        ).toBeNull();

        yield* commandDispatcher.dispatch(
          UnarchiveActivityCommand.make({
            input: { id: workspaceActivity.id },
          })
        );

        expect(
          (yield* activityQueries.getById(workspaceActivity.id)).archivedAt
        ).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "creates, renames, preserves empty patches, and deletes activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity } = yield* setup;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

        const command = yield* CreateActivityCommand.makeEffect({
          input: {
            name: ActivityName.make("Research"),
          },
        });

        const createdId = command.input.id;

        yield* commandDispatcher.dispatch(command);

        const created = yield* activityQueries.getById(createdId);

        expect(created.name).toBe("Research");

        yield* commandDispatcher.dispatch(
          UpdateActivityCommand.make({
            input: {
              id: createdId,
              patch: {
                name: ActivityName.make("Development"),
              },
            },
          })
        );

        const renamed = yield* activityQueries.getById(createdId);

        expect(renamed).toStrictEqual({ ...created, name: "Development" });

        yield* commandDispatcher.dispatch(
          UpdateActivityCommand.make({ input: { id: createdId, patch: {} } })
        );

        const activity = yield* activityQueries.getById(createdId);
        expect(activity).toStrictEqual(renamed);

        yield* commandDispatcher.dispatch(
          DeleteActivityCommand.make({ input: { id: createdId } })
        );
        expect(
          (yield* activityQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceActivity.id]);

        const getError = yield* activityQueries
          .getById(createdId)
          .pipe(Effect.flip);

        expect(getError).toStrictEqual(
          new ActivityNotFoundError({ activityId: createdId })
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "isolates reads and mutations from other-Workspace and missing activities",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceActivity, otherWorkspaceActivity } =
          yield* setup;

        const database = yield* Database;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const activityQueries = yield* ActivityQueries.pipe(
          asMember(ownerMember)
        );

        const missingId = ActivityId.make(generateUuid());

        expect(
          (yield* activityQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceActivity.id]);

        for (const id of [otherWorkspaceActivity.id, missingId]) {
          const expected = new ActivityNotFoundError({ activityId: id });

          const getError = yield* activityQueries.getById(id).pipe(Effect.flip);

          expect(getError).toStrictEqual(expected);

          const updateError = yield* commandDispatcher
            .dispatch(
              UpdateActivityCommand.make({
                input: {
                  id,
                  patch: { name: ActivityName.make("Changed") },
                },
              })
            )
            .pipe(Effect.flip);

          expect(updateError).toStrictEqual(expected);

          const archiveError = yield* commandDispatcher
            .dispatch(
              ArchiveActivityCommand.make({
                input: {
                  id,
                  archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
                },
              })
            )
            .pipe(Effect.flip);

          expect(archiveError).toStrictEqual(expected);

          const unarchiveError = yield* commandDispatcher
            .dispatch(UnarchiveActivityCommand.make({ input: { id } }))
            .pipe(Effect.flip);

          expect(unarchiveError).toStrictEqual(expected);

          const deleteError = yield* commandDispatcher
            .dispatch(DeleteActivityCommand.make({ input: { id } }))
            .pipe(Effect.flip);

          expect(deleteError).toStrictEqual(expected);
        }

        const rows = yield* database.drizzle
          .select()
          .from(activitiesTable)
          .execute()
          .pipe(asDatabaseOwner);

        expect(rows.map((row) => row.id).toSorted()).toStrictEqual(
          [workspaceActivity.id, otherWorkspaceActivity.id].toSorted()
        );
        expect(
          rows.find((row) => row.id === otherWorkspaceActivity.id)
        ).toMatchObject({
          name: "Other workspace activity",
          archivedAt: null,
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes only activities without time entries", () =>
    Effect.gen(function* () {
      const { workspace, ownerMember, workspaceActivity } = yield* setup;

      const commandDispatcher = yield* CommandDispatcher.pipe(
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

      const deleteError = yield* commandDispatcher
        .dispatch(
          DeleteActivityCommand.make({ input: { id: workspaceActivity.id } })
        )
        .pipe(Effect.flip);

      expect(deleteError).toStrictEqual(
        new ActivityInUseError({ activityId: workspaceActivity.id })
      );

      yield* commandDispatcher.dispatch(
        DeleteActivityCommand.make({ input: { id: unusedActivity.id } })
      );

      expect(
        (yield* activityQueries.list).map((activity) => activity.id)
      ).toStrictEqual([workspaceActivity.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("rejects new time entries for an archived activity", () =>
    Effect.gen(function* () {
      const { ownerMember, workspaceActivity } = yield* setup;

      const commandDispatcher = yield* CommandDispatcher.pipe(
        asMember(ownerMember)
      );

      yield* commandDispatcher.dispatch(
        ArchiveActivityCommand.make({
          input: {
            id: workspaceActivity.id,
            archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
          },
        })
      );

      const startError = yield* commandDispatcher
        .dispatch(
          StartTimerCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              projectId: null,
              activityId: workspaceActivity.id,
              startedAt: DateTime.makeUnsafe("2026-10-02T09:00:00Z"),
            },
          })
        )
        .pipe(Effect.flip);

      expect(startError).toStrictEqual(
        new ActivityNotAssignableError({ activityId: workspaceActivity.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
