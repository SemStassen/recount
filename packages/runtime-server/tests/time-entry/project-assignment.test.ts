import { describe, expect, it } from "@effect/vitest";
import { Database, timeEntriesTable } from "@recount/db";
import { ProjectNotFoundError } from "@recount/domain/project";
import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { generateUuid, ProjectId, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
} from "../harness/runtime.ts";

const missingProjectId = ProjectId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const range = { start: startedAt, end: stoppedAt };

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    workspaceMember: yield* seedUserWithWorkspaceMembership({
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
        const { workspaceMember, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const dispatch = dispatchAsWorkspaceMember(workspaceMember);

        const timeEntryQueries = yield* TimeEntryQueries.pipe(
          asWorkspaceMember(workspaceMember)
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* dispatch(
            CreateTimeEntryCommand.make({
              timeEntryId: TimeEntryId.make(generateUuid()),
              workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
              projectId,
              activityId: null,
              interval: { start: startedAt, end: stoppedAt },
            })
          ).pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        const rows = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        expect(rows).toHaveLength(0);

        for (const projectId of [workspaceProject.id, null]) {
          const command = CreateTimeEntryCommand.make({
            timeEntryId: TimeEntryId.make(generateUuid()),
            workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
            projectId,
            activityId: null,
            interval: { start: startedAt, end: stoppedAt },
          });

          yield* dispatch(command);

          const timeEntries = yield* timeEntryQueries.list(range);

          expect(
            timeEntries.find(({ id }) => id === command.timeEntryId)?.projectId
          ).toBe(projectId);
        }
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "validates reassignment, preserves failed updates, and permits unlinking",
    () =>
      Effect.gen(function* () {
        const { workspaceMember, workspaceProject, otherWorkspaceProject } =
          yield* setup;

        const database = yield* Database;

        const dispatch = dispatchAsWorkspaceMember(workspaceMember);

        const timeEntryQueries = yield* TimeEntryQueries.pipe(
          asWorkspaceMember(workspaceMember)
        );

        const entryId = TimeEntryId.make(generateUuid());

        yield* dispatch(
          CreateTimeEntryCommand.make({
            timeEntryId: entryId,
            workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
            projectId: null,
            activityId: null,
            interval: { start: startedAt, end: stoppedAt },
          })
        );

        for (const projectId of [missingProjectId, otherWorkspaceProject.id]) {
          const error = yield* dispatch(
            UpdateTimeEntryCommand.make({
              timeEntryId: entryId,
              patch: { projectId },
            })
          ).pipe(Effect.flip);

          expect(error).toStrictEqual(new ProjectNotFoundError({ projectId }));
        }

        const [persisted] = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .execute();

        expect(persisted?.projectId).toBeNull();

        yield* dispatch(
          UpdateTimeEntryCommand.make({
            timeEntryId: entryId,
            patch: {
              projectId: workspaceProject.id,
            },
          })
        );

        const [assigned] = yield* timeEntryQueries.list(range);

        expect(assigned?.projectId).toBe(workspaceProject.id);

        yield* dispatch(
          UpdateTimeEntryCommand.make({
            timeEntryId: entryId,
            patch: {},
          })
        );

        const afterEmptyPatch = yield* timeEntryQueries.list(range);
        expect(afterEmptyPatch).toStrictEqual([assigned]);

        yield* dispatch(
          UpdateTimeEntryCommand.make({
            timeEntryId: entryId,
            patch: {
              projectId: null,
            },
          })
        );

        const [unlinked] = yield* timeEntryQueries.list(range);
        expect(unlinked?.projectId).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
