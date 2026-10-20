import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable, timeEntriesTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { ProjectNotFoundError } from "@recount/domain/project";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { generateUUID, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect, Layer } from "effect";

import { ActivityLookupRepositoryPgLayer } from "../../src/capabilities/activity/activity-lookup-repository.pg.ts";
import { ProjectLookupRepositoryPgLayer } from "../../src/capabilities/project/project-lookup-repository.pg.ts";
import { TimeEntryLookupRepositoryPgLayer } from "../../src/capabilities/time-tracking/time-entry-lookup-repository.pg.ts";
import { EventStorePgLayer } from "../../src/execution/event-store.pg.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspace = makeWorkspaceFixture();

const otherWorkspace = makeWorkspaceFixture();

const localProjectId = ProjectId.make(generateUUID());

const foreignProjectId = ProjectId.make(generateUUID());

const missingProjectId = ProjectId.make(generateUUID());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const member = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture(),
});

const harness = makeRuntimeTestHarness({
  database: pgliteDatabaseLayer,
  workspaces: [{ workspace, members: [member] }, { workspace: otherWorkspace }],
  services: TimeTrackingOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActivityLookupRepositoryPgLayer,
        ProjectLookupRepositoryPgLayer,
        TimeEntryLookupRepositoryPgLayer,
        EventStorePgLayer
      )
    )
  ),
});

const setup = Effect.gen(function* () {
  const database = yield* Database;
  yield* database.drizzle
    .insert(projectsTable)
    .values([
      {
        id: localProjectId,
        workspaceId: workspace.id,
        name: "Local",
      },
      {
        id: foreignProjectId,
        workspaceId: otherWorkspace.id,
        name: "Foreign",
      },
    ])
    .execute();

  return { database, timeTrackingOperations: yield* TimeTrackingOperations };
});

describe("time-tracking project assignment", () => {
  it.effect(
    "rejects missing and foreign projects before starting a timer",
    () =>
      Effect.gen(function* () {
        const { database, timeTrackingOperations } = yield* setup;

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* timeTrackingOperations
            .startTimer({
              id: TimeEntryId.make(generateUUID()),
              projectId,
              activityId: null,
              startedAt,
            })
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        expect(
          yield* database.drizzle.select().from(timeEntriesTable).execute()
        ).toHaveLength(0);

        const timer = yield* timeTrackingOperations.startTimer({
          id: TimeEntryId.make(generateUUID()),
          projectId: localProjectId,
          activityId: null,
          startedAt,
        });

        expect(timer.projectId).toBe(localProjectId);
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { database, timeTrackingOperations } = yield* setup;

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* timeTrackingOperations
            .createCompletedTimeEntry({
              id: TimeEntryId.make(generateUUID()),
              projectId,
              activityId: null,
              startedAt,
              stoppedAt,
            })
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        expect(
          yield* database.drizzle.select().from(timeEntriesTable).execute()
        ).toHaveLength(0);

        for (const projectId of [localProjectId, null]) {
          const entry = yield* timeTrackingOperations.createCompletedTimeEntry({
            id: TimeEntryId.make(generateUUID()),
            projectId,
            activityId: null,
            startedAt,
            stoppedAt,
          });

          expect(entry.projectId).toBe(projectId);
        }
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const { database, timeTrackingOperations } = yield* setup;

        const entry = yield* timeTrackingOperations.createCompletedTimeEntry({
          id: TimeEntryId.make(generateUUID()),
          projectId: null,
          activityId: null,
          startedAt,
          stoppedAt,
        });

        for (const projectId of [missingProjectId, foreignProjectId]) {
          const error = yield* timeTrackingOperations
            .updateCompletedTimeEntry({ id: entry.id, patch: { projectId } })
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        const [persisted] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        expect(persisted?.projectId).toBeNull();

        const assigned = yield* timeTrackingOperations.updateCompletedTimeEntry(
          {
            id: entry.id,
            patch: {
              projectId: localProjectId,
            },
          }
        );

        expect(assigned.projectId).toBe(localProjectId);
        expect(
          yield* timeTrackingOperations.updateCompletedTimeEntry({
            id: entry.id,
            patch: {},
          })
        ).toStrictEqual(assigned);
        expect(
          (yield* timeTrackingOperations.updateCompletedTimeEntry({
            id: entry.id,
            patch: {
              projectId: null,
            },
          })).projectId
        ).toBeNull();
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );
});
