import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { ArchiveClientCommand } from "@recount/domain/client";
import {
  ProjectInUseError,
  ArchiveProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import {
  ProjectNotAssignableError,
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { generateUuid, TimeEntryId } from "@recount/kernel";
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
  dispatchAs,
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
    member: yield* seedUserWithWorkspaceMembership({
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
      const { member, client, project, clientProject } = yield* setup;

      const dispatch = dispatchAs(member);

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(member)
      );

      const timeEntryQueries = yield* TimeEntryQueries.pipe(
        asWorkspaceMember(member)
      );

      const createEntry = Effect.fnUntraced(function* (
        projectId: typeof project.id
      ) {
        const command = CreateTimeEntryCommand.make({
          input: {
            id: TimeEntryId.make(generateUuid()),
            workspaceMemberId: member.activeWorkspaceMember.id,
            projectId,
            activityId: null,
            interval: { start: startedAt, end: stoppedAt },
          },
        });

        yield* dispatch(command);

        const timeEntries = yield* timeEntryQueries.list(range);

        return timeEntries.find(({ id }) => id === command.input.id);
      });

      yield* dispatch(
        ArchiveProjectCommand.make({
          input: {
            id: project.id,
            archivedAt: archiveTime,
          },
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
          input: {
            id: client.id,
            archivedAt: archiveTime,
          },
        })
      );

      expect((yield* createEntry(clientProject.id))?.projectId).toBe(
        clientProject.id
      );

      yield* dispatch(
        UnarchiveProjectCommand.make({ input: { id: project.id } })
      );

      expect((yield* createEntry(project.id))?.projectId).toBe(project.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "keeps existing entries editable after their project is archived",
    () =>
      Effect.gen(function* () {
        const { member, project } = yield* setup;

        const dispatch = dispatchAs(member);

        const timeEntryQueries = yield* TimeEntryQueries.pipe(
          asWorkspaceMember(member)
        );

        const entry = yield* seedTimeEntry({
          member,
          projectId: project.id,
          interval: { start: startedAt, end: stoppedAt },
        });

        yield* dispatch(
          ArchiveProjectCommand.make({
            input: {
              id: project.id,
              archivedAt: archiveTime,
            },
          })
        );

        const updatedInterval = {
          start: startedAt,
          end: DateTime.makeUnsafe("2026-10-08T11:00:00Z"),
        };

        yield* dispatch(
          UpdateTimeEntryCommand.make({
            input: {
              id: entry.id,
              patch: { interval: updatedInterval },
            },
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
      const { member, project, clientProject } = yield* setup;

      const database = yield* Database;

      const dispatch = dispatchAs(member);

      yield* seedTimeEntry({
        member,
        projectId: project.id,
        interval: { start: startedAt, end: stoppedAt },
      });

      const deleteError = yield* dispatch(
        DeleteProjectCommand.make({ input: { id: project.id } })
      ).pipe(Effect.flip);

      expect(deleteError).toStrictEqual(
        new ProjectInUseError({ projectId: project.id })
      );

      yield* dispatch(
        DeleteProjectCommand.make({ input: { id: clientProject.id } })
      );

      expect(
        (yield* database.drizzle.select().from(projectsTable).execute()).map(
          ({ id }) => id
        )
      ).toStrictEqual([project.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
