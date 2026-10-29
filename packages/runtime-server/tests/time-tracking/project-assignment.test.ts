import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  TimeTrackingOperations,
  CreateCompletedTimeEntryCommand,
  StartTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import { generateUuid, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const missingProjectId = ProjectId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    member: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    }),
    workspaceProject: yield* seedProject({ workspace }),
    otherWorkspaceProject: yield* seedProject({ workspace: otherWorkspace }),
  };
});

describe("time-tracking project assignment", () => {
  it.effect(
    "rejects missing and other-Workspace projects before starting a timer",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
          asMember(member)
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* timeTrackingOperations
            .startTimer(
              StartTimerCommand.make({
                input: {
                  id: TimeEntryId.make(generateUuid()),
                  projectId,
                  activityId: null,
                  startedAt,
                },
              })
            )
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        expect(
          yield* database.drizzle.select().from(timeEntriesTable).execute()
        ).toHaveLength(0);

        const timer = yield* timeTrackingOperations.startTimer(
          StartTimerCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              projectId: workspaceProject.id,
              activityId: null,
              startedAt,
            },
          })
        );

        expect(timer.projectId).toBe(workspaceProject.id);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
          asMember(member)
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* timeTrackingOperations
            .createCompletedTimeEntry(
              CreateCompletedTimeEntryCommand.make({
                input: {
                  id: TimeEntryId.make(generateUuid()),
                  projectId,
                  activityId: null,
                  startedAt,
                  stoppedAt,
                },
              })
            )
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        expect(
          yield* database.drizzle.select().from(timeEntriesTable).execute()
        ).toHaveLength(0);

        for (const projectId of [workspaceProject.id, null]) {
          const entry = yield* timeTrackingOperations.createCompletedTimeEntry(
            CreateCompletedTimeEntryCommand.make({
              input: {
                id: TimeEntryId.make(generateUuid()),
                projectId,
                activityId: null,
                startedAt,
                stoppedAt,
              },
            })
          );

          expect(entry.projectId).toBe(projectId);
        }
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
          asMember(member)
        );

        const entry = yield* timeTrackingOperations.createCompletedTimeEntry(
          CreateCompletedTimeEntryCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              projectId: null,
              activityId: null,
              startedAt,
              stoppedAt,
            },
          })
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* timeTrackingOperations
            .updateCompletedTimeEntry(
              UpdateCompletedTimeEntryCommand.make({
                input: {
                  id: entry.id,
                  patch: { projectId },
                },
              })
            )
            .pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        const [persisted] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        expect(persisted?.projectId).toBeNull();

        const assigned = yield* timeTrackingOperations.updateCompletedTimeEntry(
          UpdateCompletedTimeEntryCommand.make({
            input: {
              id: entry.id,
              patch: {
                projectId: workspaceProject.id,
              },
            },
          })
        );

        expect(assigned.projectId).toBe(workspaceProject.id);
        expect(
          yield* timeTrackingOperations.updateCompletedTimeEntry(
            UpdateCompletedTimeEntryCommand.make({
              input: {
                id: entry.id,
                patch: {},
              },
            })
          )
        ).toStrictEqual(assigned);
        expect(
          (yield* timeTrackingOperations.updateCompletedTimeEntry(
            UpdateCompletedTimeEntryCommand.make({
              input: {
                id: entry.id,
                patch: {
                  projectId: null,
                },
              },
            })
          )).projectId
        ).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
