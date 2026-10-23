import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { ProjectNotFoundError } from "@recount/domain/project";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { generateUUID, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { makeProjectFixture, givenProject } from "../fixtures/project.ts";
import { makeUserFixture, givenUser } from "../fixtures/user.ts";
import {
  makeWorkspaceMemberFixture,
  givenWorkspaceMember,
} from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture, givenWorkspace } from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspace = makeWorkspaceFixture();

const otherWorkspace = makeWorkspaceFixture();

const user = makeUserFixture();

const member = makeWorkspaceMemberFixture({ user });

const local = makeProjectFixture({ name: "Local" });

const foreign = makeProjectFixture({ name: "Foreign" });

const missingProjectId = ProjectId.make(generateUUID());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const harness = makeRuntimeTestHarness({
  given: [
    givenWorkspace(workspace),
    givenWorkspace(otherWorkspace),
    givenUser(user),
    givenWorkspaceMember({ workspace, member }),
    givenProject({ workspace, project: local }),
    givenProject({ workspace: otherWorkspace, project: foreign }),
  ],
});

describe("time-tracking project assignment", () => {
  it.effect(
    "rejects missing and foreign projects before starting a timer",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const timeTrackingOperations = yield* TimeTrackingOperations;

        for (const projectId of [missingProjectId, foreign.id]) {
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
          projectId: local.id,
          activityId: null,
          startedAt,
        });

        expect(timer.projectId).toBe(local.id);
      }).pipe(harness.asMember(member), Effect.provide(harness.layer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const timeTrackingOperations = yield* TimeTrackingOperations;

        for (const projectId of [missingProjectId, foreign.id]) {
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

        for (const projectId of [local.id, null]) {
          const entry = yield* timeTrackingOperations.createCompletedTimeEntry({
            id: TimeEntryId.make(generateUUID()),
            projectId,
            activityId: null,
            startedAt,
            stoppedAt,
          });

          expect(entry.projectId).toBe(projectId);
        }
      }).pipe(harness.asMember(member), Effect.provide(harness.layer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const timeTrackingOperations = yield* TimeTrackingOperations;

        const entry = yield* timeTrackingOperations.createCompletedTimeEntry({
          id: TimeEntryId.make(generateUUID()),
          projectId: null,
          activityId: null,
          startedAt,
          stoppedAt,
        });

        for (const projectId of [missingProjectId, foreign.id]) {
          const error = yield* timeTrackingOperations
            .updateCompletedTimeEntry(entry.id, { projectId })
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        const [persisted] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        expect(persisted?.projectId).toBeNull();

        const assigned = yield* timeTrackingOperations.updateCompletedTimeEntry(
          entry.id,
          {
            projectId: local.id,
          }
        );

        expect(assigned.projectId).toBe(local.id);
        expect(
          yield* timeTrackingOperations.updateCompletedTimeEntry(entry.id, {})
        ).toStrictEqual(assigned);
        expect(
          (yield* timeTrackingOperations.updateCompletedTimeEntry(entry.id, {
            projectId: null,
          })).projectId
        ).toBeNull();
      }).pipe(harness.asMember(member), Effect.provide(harness.layer))
  );
});
