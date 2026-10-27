import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { ClientOperations } from "@recount/domain/client";
import { ProjectInUseError, ProjectOperations } from "@recount/domain/project";
import {
  ProjectNotAssignableError,
  TimeTrackingOperations,
} from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";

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
  it.effect(
    "archives a project for new work through its own archive or its client's",
    () =>
      Effect.gen(function* () {
        const { member, client, project, clientProject } = yield* setup;

        const projectOperations = yield* ProjectOperations.pipe(
          asMember(member)
        );

        const clientOperations = yield* ClientOperations.pipe(asMember(member));

        const projectQueries = yield* ProjectQueries.pipe(asMember(member));

        const timeTrackingOperations = yield* TimeTrackingOperations.pipe(
          asMember(member)
        );

        const createEntry = (projectId: typeof project.id) =>
          timeTrackingOperations.createCompletedTimeEntry({
            id: TimeEntryId.make(generateUUID()),
            projectId,
            activityId: null,
            startedAt,
            stoppedAt,
          });

        const archived = yield* projectOperations.archive(
          project.id,
          archiveTime
        );

        expect(archived.archivedAt).toStrictEqual(archiveTime);

        yield* clientOperations.archive(client.id, archiveTime);

        const views = yield* projectQueries.list;

        expect(
          views.map(({ id, archivedAt, isArchived }) => ({
            id,
            archivedAt,
            isArchived,
          }))
        ).toStrictEqual(
          expect.arrayContaining([
            { id: project.id, archivedAt: archiveTime, isArchived: true },
            { id: clientProject.id, archivedAt: null, isArchived: true },
          ])
        );

        for (const projectId of [project.id, clientProject.id]) {
          expect(yield* createEntry(projectId).pipe(Effect.flip)).toStrictEqual(
            new ProjectNotAssignableError({ projectId })
          );
          expect(
            yield* timeTrackingOperations
              .startTimer({
                id: TimeEntryId.make(generateUUID()),
                projectId,
                activityId: null,
                startedAt,
              })
              .pipe(Effect.flip)
          ).toStrictEqual(new ProjectNotAssignableError({ projectId }));
        }

        yield* projectOperations.unarchive(project.id);
        yield* clientOperations.unarchive(client.id);

        expect(
          (yield* projectQueries.list).every(({ isArchived }) => !isArchived)
        ).toBe(true);
        expect((yield* createEntry(clientProject.id)).projectId).toBe(
          clientProject.id
        );
      }).pipe(Effect.provide(RuntimeTestLayer))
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

        yield* projectOperations.archive(project.id, archiveTime);

        const updated = yield* timeTrackingOperations.updateCompletedTimeEntry(
          entry.id,
          { stoppedAt: DateTime.makeUnsafe("2026-10-08T11:00:00Z") }
        );

        expect(updated.projectId).toBe(project.id);
      }).pipe(Effect.provide(RuntimeTestLayer))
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
        yield* projectOperations.delete(project.id).pipe(Effect.flip)
      ).toStrictEqual(new ProjectInUseError({ projectId: project.id }));

      yield* projectOperations.delete(clientProject.id);

      expect(
        (yield* database.drizzle.select().from(projectsTable).execute()).map(
          ({ id }) => id
        )
      ).toStrictEqual([project.id]);
    }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
