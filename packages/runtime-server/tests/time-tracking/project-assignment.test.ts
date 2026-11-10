import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { asDatabaseOwner } from "@recount/db/tests/harness/database-owner";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  CreateCompletedTimeEntryCommand,
  StartTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import { generateUuid, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(member)
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* commandDispatcher
            .dispatch(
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

        const rows = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute()
          .pipe(asDatabaseOwner);

        expect(rows).toHaveLength(0);

        yield* commandDispatcher.dispatch(
          StartTimerCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              projectId: workspaceProject.id,
              activityId: null,
              startedAt,
            },
          })
        );

        const [timer] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute()
          .pipe(asDatabaseOwner);

        expect(timer?.projectId).toBe(workspaceProject.id);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "validates projects when creating completed entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(member)
        );

        const timeTrackingQueries = yield* TimeTrackingQueries.pipe(
          asMember(member)
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* commandDispatcher
            .dispatch(
              CreateCompletedTimeEntryCommand.make({
                input: {
                  id: TimeEntryId.make(generateUuid()),
                  workspaceMemberId: member.member.id,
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

        const rows = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute()
          .pipe(asDatabaseOwner);

        expect(rows).toHaveLength(0);

        for (const projectId of [workspaceProject.id, null]) {
          const command = CreateCompletedTimeEntryCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              workspaceMemberId: member.member.id,
              projectId,
              activityId: null,
              startedAt,
              stoppedAt,
            },
          });

          yield* commandDispatcher.dispatch(command);

          expect(
            (yield* timeTrackingQueries.getTimeEntry(command.input.id))
              .projectId
          ).toBe(projectId);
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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(member)
        );

        const timeTrackingQueries = yield* TimeTrackingQueries.pipe(
          asMember(member)
        );

        const entryId = TimeEntryId.make(generateUuid());

        yield* commandDispatcher.dispatch(
          CreateCompletedTimeEntryCommand.make({
            input: {
              id: entryId,
              workspaceMemberId: member.member.id,
              projectId: null,
              activityId: null,
              startedAt,
              stoppedAt,
            },
          })
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* commandDispatcher
            .dispatch(
              UpdateCompletedTimeEntryCommand.make({
                input: {
                  id: entryId,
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
          .execute()
          .pipe(asDatabaseOwner);

        expect(persisted?.projectId).toBeNull();

        yield* commandDispatcher.dispatch(
          UpdateCompletedTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {
                projectId: workspaceProject.id,
              },
            },
          })
        );

        const assigned = yield* timeTrackingQueries.getTimeEntry(entryId);

        expect(assigned.projectId).toBe(workspaceProject.id);

        yield* commandDispatcher.dispatch(
          UpdateCompletedTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {},
            },
          })
        );

        const timeEntry = yield* timeTrackingQueries.getTimeEntry(entryId);
        expect(timeEntry).toStrictEqual(assigned);

        yield* commandDispatcher.dispatch(
          UpdateCompletedTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {
                projectId: null,
              },
            },
          })
        );

        expect(
          (yield* timeTrackingQueries.getTimeEntry(entryId)).projectId
        ).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
