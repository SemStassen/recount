import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { ProjectNotFoundError } from "@recount/domain/project";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { generateUUID, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedProject } from "../seed/project.ts";
import { seedWorkspaceMember } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

const missingProjectId = ProjectId.make(generateUUID());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    member: yield* seedWorkspaceMember({ workspace }),
    workspaceProject: yield* seedProject({ workspace, name: "Project" }),
    otherWorkspaceProject: yield* seedProject({
      workspace: otherWorkspace,
      name: "Other workspace project",
    }),
  };
});

describe("time-tracking project assignment", () => {
  it.effect(
    "rejects missing and other-Workspace projects before starting a timer",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const timeTrackingOperations = yield* TimeTrackingOperations;

          for (const projectId of [
            missingProjectId,
            otherWorkspaceProject.id,
          ]) {
            const error = yield* timeTrackingOperations
              .startTimer({
                id: TimeEntryId.make(generateUUID()),
                projectId,
                activityId: null,
                startedAt,
              })
              .pipe(Effect.flip);

            expect(error).toStrictEqual(
              new ProjectNotFoundError({ projectId })
            );
          }

          expect(
            yield* database.drizzle.select().from(timeEntriesTable).execute()
          ).toHaveLength(0);

          const timer = yield* timeTrackingOperations.startTimer({
            id: TimeEntryId.make(generateUUID()),
            projectId: workspaceProject.id,
            activityId: null,
            startedAt,
          });

          expect(timer.projectId).toBe(workspaceProject.id);
        }).pipe(asMember(member));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const timeTrackingOperations = yield* TimeTrackingOperations;

          for (const projectId of [
            missingProjectId,
            otherWorkspaceProject.id,
          ]) {
            const error = yield* timeTrackingOperations
              .createCompletedTimeEntry({
                id: TimeEntryId.make(generateUUID()),
                projectId,
                activityId: null,
                startedAt,
                stoppedAt,
              })
              .pipe(Effect.flip);

            expect(error).toStrictEqual(
              new ProjectNotFoundError({ projectId })
            );
          }

          expect(
            yield* database.drizzle.select().from(timeEntriesTable).execute()
          ).toHaveLength(0);

          for (const projectId of [workspaceProject.id, null]) {
            const entry =
              yield* timeTrackingOperations.createCompletedTimeEntry({
                id: TimeEntryId.make(generateUUID()),
                projectId,
                activityId: null,
                startedAt,
                stoppedAt,
              });

            expect(entry.projectId).toBe(projectId);
          }
        }).pipe(asMember(member));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const timeTrackingOperations = yield* TimeTrackingOperations;

          const entry = yield* timeTrackingOperations.createCompletedTimeEntry({
            id: TimeEntryId.make(generateUUID()),
            projectId: null,
            activityId: null,
            startedAt,
            stoppedAt,
          });

          for (const projectId of [
            missingProjectId,
            otherWorkspaceProject.id,
          ]) {
            const error = yield* timeTrackingOperations
              .updateCompletedTimeEntry(entry.id, { projectId })
              .pipe(Effect.flip);

            expect(error).toStrictEqual(
              new ProjectNotFoundError({ projectId })
            );
          }

          const [persisted] = yield* database.drizzle
            .select()
            .from(timeEntriesTable)
            .execute();

          expect(persisted?.projectId).toBeNull();

          const assigned =
            yield* timeTrackingOperations.updateCompletedTimeEntry(entry.id, {
              projectId: workspaceProject.id,
            });

          expect(assigned.projectId).toBe(workspaceProject.id);
          expect(
            yield* timeTrackingOperations.updateCompletedTimeEntry(entry.id, {})
          ).toStrictEqual(assigned);
          expect(
            (yield* timeTrackingOperations.updateCompletedTimeEntry(entry.id, {
              projectId: null,
            })).projectId
          ).toBeNull();
        }).pipe(asMember(member));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
