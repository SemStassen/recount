import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { generateUuid, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const missingProjectId = ProjectId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const range = { start: startedAt, end: stoppedAt };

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

describe("Time Entry project assignment", () => {
  it.effect(
    "validates projects when creating entries and allows no project",
    () =>
      Effect.gen(function* () {
        const { member, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(member)
        );

        const timeEntryQueries = yield* TimeEntryQueries.pipe(asMember(member));

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* commandDispatcher
            .dispatch(
              CreateTimeEntryCommand.make({
                input: {
                  id: TimeEntryId.make(generateUuid()),
                  workspaceMemberId: member.activeWorkspaceMember.id,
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
          .execute();

        expect(rows).toHaveLength(0);

        for (const projectId of [workspaceProject.id, null]) {
          const command = CreateTimeEntryCommand.make({
            input: {
              id: TimeEntryId.make(generateUuid()),
              workspaceMemberId: member.activeWorkspaceMember.id,
              projectId,
              activityId: null,
              startedAt,
              stoppedAt,
            },
          });

          yield* commandDispatcher.dispatch(command);

          const timeEntries = yield* timeEntryQueries.list(range);

          expect(
            timeEntries.find(({ id }) => id === command.input.id)?.projectId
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

        const timeEntryQueries = yield* TimeEntryQueries.pipe(asMember(member));

        const entryId = TimeEntryId.make(generateUuid());

        yield* commandDispatcher.dispatch(
          CreateTimeEntryCommand.make({
            input: {
              id: entryId,
              workspaceMemberId: member.activeWorkspaceMember.id,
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
              UpdateTimeEntryCommand.make({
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
          .execute();

        expect(persisted?.projectId).toBeNull();

        yield* commandDispatcher.dispatch(
          UpdateTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {
                projectId: workspaceProject.id,
              },
            },
          })
        );

        const [assigned] = yield* timeEntryQueries.list(range);

        expect(assigned?.projectId).toBe(workspaceProject.id);

        yield* commandDispatcher.dispatch(
          UpdateTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {},
            },
          })
        );

        const afterEmptyPatch = yield* timeEntryQueries.list(range);
        expect(afterEmptyPatch).toStrictEqual([assigned]);

        yield* commandDispatcher.dispatch(
          UpdateTimeEntryCommand.make({
            input: {
              id: entryId,
              patch: {
                projectId: null,
              },
            },
          })
        );

        const [unlinked] = yield* timeEntryQueries.list(range);
        expect(unlinked?.projectId).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
