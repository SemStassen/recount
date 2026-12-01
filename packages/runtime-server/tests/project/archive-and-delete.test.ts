import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { ArchiveClientCommand } from "@recount/domain/client";
import {
  ProjectInUseError,
  ProjectName,
  ProjectNotFoundError,
  ArchiveProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "@recount/domain/project";
import {
  ProjectNotAssignableError,
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
} from "../harness/runtime.ts";

const archiveTime = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const range = { start: startedAt, end: stoppedAt };

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const client = yield* seedClient({ workspace });

  return {
    workspace,
    workspaceMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
    client,
    project: yield* seedProject({ workspace }),
    clientProject: yield* seedProject({
      workspace,
      clientId: client.id,
      name: "Client project",
    }),
  };
});

describe("project archive and delete", () => {
  it.effect("archives a project for new work, independent of its client", () =>
    Effect.gen(function* () {
      const { workspaceMember, client, project, clientProject } = yield* setup;

      const dispatch = dispatchAsWorkspaceMember(workspaceMember);

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(workspaceMember)
      );

      const timeEntryQueries = yield* TimeEntryQueries.pipe(
        asWorkspaceMember(workspaceMember)
      );

      const createEntry = Effect.fnUntraced(function* (
        projectId: typeof project.id
      ) {
        const command = CreateTimeEntryCommand.make({
          timeEntryId: TimeEntryId.make(generateUuid()),
          workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
          projectId,
          activityId: null,
          interval: { start: startedAt, end: stoppedAt },
        });

        yield* dispatch(command);

        const timeEntries = yield* timeEntryQueries.list(range);

        return timeEntries.find(({ id }) => id === command.timeEntryId);
      });

      yield* dispatch(
        ArchiveProjectCommand.make({
          projectId: project.id,
          archivedAt: archiveTime,
        })
      );

      expect(
        (yield* projectQueries.getById(project.id)).archivedAt
      ).toStrictEqual(archiveTime);
      const entryError = yield* createEntry(project.id).pipe(Effect.flip);
      expect(entryError).toStrictEqual(
        new ProjectNotAssignableError({ projectId: project.id })
      );

      yield* dispatch(
        ArchiveClientCommand.make({
          clientId: client.id,
          archivedAt: archiveTime,
        })
      );

      expect((yield* createEntry(clientProject.id))?.projectId).toBe(
        clientProject.id
      );

      yield* dispatch(UnarchiveProjectCommand.make({ projectId: project.id }));

      expect((yield* createEntry(project.id))?.projectId).toBe(project.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "keeps existing entries editable after their project is archived",
    () =>
      Effect.gen(function* () {
        const { workspaceMember, project } = yield* setup;

        const dispatch = dispatchAsWorkspaceMember(workspaceMember);

        const timeEntryQueries = yield* TimeEntryQueries.pipe(
          asWorkspaceMember(workspaceMember)
        );

        const entry = yield* seedTimeEntry({
          workspaceMember,
          projectId: project.id,
          interval: { start: startedAt, end: stoppedAt },
        });

        yield* dispatch(
          ArchiveProjectCommand.make({
            projectId: project.id,
            archivedAt: archiveTime,
          })
        );

        const updatedInterval = {
          start: startedAt,
          end: DateTime.makeUnsafe("2026-10-08T11:00:00Z"),
        };

        yield* dispatch(
          UpdateTimeEntryCommand.make({
            timeEntryId: entry.id,
            patch: { interval: updatedInterval },
          })
        );

        const timeEntries = yield* timeEntryQueries.list(range);

        expect(timeEntries).toStrictEqual([
          { ...entry, interval: updatedInterval },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes only projects without time entries", () =>
    Effect.gen(function* () {
      const { workspaceMember, project, clientProject } = yield* setup;

      const database = yield* Database;

      const dispatch = dispatchAsWorkspaceMember(workspaceMember);

      yield* seedTimeEntry({
        workspaceMember,
        projectId: project.id,
        interval: { start: startedAt, end: stoppedAt },
      });

      const deleteError = yield* dispatch(
        DeleteProjectCommand.make({ projectId: project.id })
      ).pipe(Effect.flip);

      expect(deleteError).toStrictEqual(
        new ProjectInUseError({ projectId: project.id })
      );

      yield* dispatch(
        DeleteProjectCommand.make({ projectId: clientProject.id })
      );

      expect(
        (yield* database.drizzle.select().from(projectsTable).execute()).map(
          ({ id }) => id
        )
      ).toStrictEqual([project.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "an owner of another Workspace cannot update, archive or delete a Project by its id",
    () =>
      Effect.gen(function* () {
        const { project } = yield* setup;

        const database = yield* Database;

        const otherWorkspaceOwner = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        const projectId = project.id;

        const errors = yield* Effect.forEach(
          [
            UpdateProjectCommand.make({
              projectId,
              patch: { name: ProjectName.make("Taken over") },
            }),
            ArchiveProjectCommand.make({ projectId }),
            DeleteProjectCommand.make({ projectId }),
          ],
          (command) =>
            dispatchAsWorkspaceMember(otherWorkspaceOwner)(command).pipe(
              Effect.flip
            )
        );

        expect(errors).toStrictEqual([
          new ProjectNotFoundError({ projectId }),
          new ProjectNotFoundError({ projectId }),
          new ProjectNotFoundError({ projectId }),
        ]);
        expect(
          yield* database.drizzle
            .select({
              name: projectsTable.name,
              archivedAt: projectsTable.archivedAt,
            })
            .from(projectsTable)
            .where(eq(projectsTable.id, projectId))
            .execute()
        ).toStrictEqual([{ name: project.name, archivedAt: null }]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
