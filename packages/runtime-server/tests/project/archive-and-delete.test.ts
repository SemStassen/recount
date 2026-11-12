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

import { CommandDispatcher } from "#sync";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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
      client,
      name: "Client project",
    }),
  };
});

describe("project archive and delete", () => {
  it.effect("archives a project for new work, independent of its client", () =>
    Effect.gen(function* () {
      const { member, client, project, clientProject } = yield* setup;

      const commandDispatcher = yield* CommandDispatcher.pipe(asMember(member));

      const projectQueries = yield* ProjectQueries.pipe(asMember(member));

      const timeEntryQueries = yield* TimeEntryQueries.pipe(asMember(member));

      const createEntry = Effect.fnUntraced(function* (
        projectId: typeof project.id
      ) {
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

        return timeEntries.find(({ id }) => id === command.input.id);
      });

      yield* commandDispatcher.dispatch(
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

      yield* commandDispatcher.dispatch(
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

      yield* commandDispatcher.dispatch(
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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(member)
        );

        const timeEntryQueries = yield* TimeEntryQueries.pipe(asMember(member));

        const entry = yield* seedTimeEntry({
          member,
          project,
          startedAt,
          stoppedAt,
        });

        yield* commandDispatcher.dispatch(
          ArchiveProjectCommand.make({
            input: {
              id: project.id,
              archivedAt: archiveTime,
            },
          })
        );

        const updatedStoppedAt = DateTime.makeUnsafe("2026-10-08T11:00:00Z");

        yield* commandDispatcher.dispatch(
          UpdateTimeEntryCommand.make({
            input: {
              id: entry.id,
              patch: { stoppedAt: updatedStoppedAt },
            },
          })
        );

        const timeEntries = yield* timeEntryQueries.list(range);

        expect(timeEntries).toStrictEqual([
          { ...entry, stoppedAt: updatedStoppedAt },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes only projects without time entries", () =>
    Effect.gen(function* () {
      const { member, project, clientProject } = yield* setup;

      const database = yield* Database;

      const commandDispatcher = yield* CommandDispatcher.pipe(asMember(member));

      yield* seedTimeEntry({
        member,
        project,
        startedAt,
        stoppedAt,
      });

      const deleteError = yield* commandDispatcher
        .dispatch(DeleteProjectCommand.make({ input: { id: project.id } }))
        .pipe(Effect.flip);

      expect(deleteError).toStrictEqual(
        new ProjectInUseError({ projectId: project.id })
      );

      yield* commandDispatcher.dispatch(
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
