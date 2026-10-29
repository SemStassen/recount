import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { ClientOperations, ArchiveClientCommand } from "@recount/domain/client";
import {
  ProjectInUseError,
  ProjectOperations,
  ArchiveProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import {
  ProjectNotAssignableError,
  TimeTrackingOperations,
  CreateCompletedTimeEntryCommand,
  StartTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const archiveTime = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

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

      const projectOperations = yield* ProjectOperations.pipe(asMember(member));

      const clientOperations = yield* ClientOperations.pipe(asMember(member));

      const projectQueries = yield* ProjectQueries.pipe(asMember(member));

      const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
        asMember(member)
      );

      const createEntry = (projectId: typeof project.id) =>
        timeTrackingOperations.createCompletedTimeEntry(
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

      const archived = yield* projectOperations.archive(
        ArchiveProjectCommand.make({
          input: {
            id: project.id,
            archivedAt: archiveTime,
          },
        })
      );

      expect(archived.archivedAt).toStrictEqual(archiveTime);

      expect(
        (yield* projectQueries.getById(project.id)).archivedAt
      ).toStrictEqual(archiveTime);
      expect(yield* createEntry(project.id).pipe(Effect.flip)).toStrictEqual(
        new ProjectNotAssignableError({ projectId: project.id })
      );
      expect(
        yield* timeTrackingOperations
          .startTimer(
            StartTimerCommand.make({
              input: {
                id: TimeEntryId.make(generateUuid()),
                projectId: project.id,
                activityId: null,
                startedAt,
              },
            })
          )
          .pipe(Effect.flip)
      ).toStrictEqual(new ProjectNotAssignableError({ projectId: project.id }));

      yield* clientOperations.archive(
        ArchiveClientCommand.make({
          input: {
            id: client.id,
            archivedAt: archiveTime,
          },
        })
      );

      expect((yield* createEntry(clientProject.id)).projectId).toBe(
        clientProject.id
      );

      yield* projectOperations.unarchive(
        UnarchiveProjectCommand.make({ input: { id: project.id } })
      );

      expect((yield* createEntry(project.id)).projectId).toBe(project.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "keeps existing entries editable after their project is archived",
    () =>
      Effect.gen(function* () {
        const { member, project } = yield* setup;

        const projectOperations = yield* ProjectOperations.pipe(
          asMember(member)
        );

        const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
          asMember(member)
        );

        const entry = yield* seedCompletedTimeEntry({
          member,
          project,
          startedAt,
          stoppedAt,
        });

        yield* projectOperations.archive(
          ArchiveProjectCommand.make({
            input: {
              id: project.id,
              archivedAt: archiveTime,
            },
          })
        );

        const updated = yield* timeTrackingOperations.updateCompletedTimeEntry(
          UpdateCompletedTimeEntryCommand.make({
            input: {
              id: entry.id,
              patch: { stoppedAt: DateTime.makeUnsafe("2026-10-08T11:00:00Z") },
            },
          })
        );

        expect(updated.projectId).toBe(project.id);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes only projects without time entries", () =>
    Effect.gen(function* () {
      const { member, project, clientProject } = yield* setup;

      const database = yield* Database;

      const projectOperations = yield* ProjectOperations.pipe(asMember(member));

      yield* seedCompletedTimeEntry({
        member,
        project,
        startedAt,
        stoppedAt,
      });

      expect(
        yield* projectOperations
          .delete(DeleteProjectCommand.make({ input: { id: project.id } }))
          .pipe(Effect.flip)
      ).toStrictEqual(new ProjectInUseError({ projectId: project.id }));

      yield* projectOperations.delete(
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
