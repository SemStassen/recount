import { assert, describe, it } from "@effect/vitest";
/* oxlint-disable typescript/no-unsafe-type-assertion */
import { AuthorizationDeniedError } from "@recount/authorization";
import { ProjectId, WorkspaceId, WorkspaceRole } from "@recount/core";
import { Database } from "@recount/db";
import { Project } from "@recount/project";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { DateTime, Effect, Layer, Result, Schema } from "effect";

import {
  ProjectQueries,
  layer as projectQueriesLayer,
} from "../../src/project/project-queries";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000004");
const secondProjectId = decode(ProjectId)(
  "01890f47-7c00-7000-8000-000000000005"
);
const thirdProjectId = decode(ProjectId)(
  "01890f47-7c00-7000-8000-000000000006"
);
const ownerRole = WorkspaceRole.make("Owner");
const memberRole = WorkspaceRole.make("Member");

const makeProject = (
  projectWorkspaceId: Project["workspaceId"],
  archivedAt: Project["archivedAt"] = null,
  id: Project["id"] = projectId
) =>
  Project.make({
    id,
    workspaceId: projectWorkspaceId,
    name: "Internal",
    isBillable: false,
    archivedAt,
  });

describe("ProjectQueries", () => {
  it.effect("uses the explicit Workspace for every execution", () => {
    const active = makeProject(workspaceId);
    const archived = makeProject(
      otherWorkspaceId,
      DateTime.makeUnsafe("2026-07-20T12:00:00Z")
    );
    const projects = [active, archived];
    const queries = ProjectQueries.of({
      available: ({ workspaceId: selectedWorkspaceId }) =>
        Effect.succeed(
          projects.filter(
            (project) =>
              project.workspaceId === selectedWorkspaceId &&
              Project.isAvailableForAssignment(project)
          )
        ),
      all: ({ workspaceId: selectedWorkspaceId }) =>
        Effect.succeed(
          projects.filter(
            (project) => project.workspaceId === selectedWorkspaceId
          )
        ),
    });
    const run = (
      query: ProjectQueries["Service"]["all"],
      selectedWorkspaceId: WorkspaceId
    ) => query({ workspaceId: selectedWorkspaceId, role: ownerRole });

    return Effect.gen(function* () {
      assert.deepStrictEqual(yield* run(queries.all, workspaceId), [active]);
      assert.deepStrictEqual(
        yield* run(queries.available, otherWorkspaceId),
        []
      );
      assert.deepStrictEqual(yield* run(queries.all, otherWorkspaceId), [
        archived,
      ]);
    });
  });

  it.effect("filters concrete queries by Workspace and availability", () => {
    const active = makeProject(workspaceId);
    const archived = makeProject(
      workspaceId,
      DateTime.makeUnsafe("2026-07-20T12:00:00Z"),
      secondProjectId
    );
    const foreign = makeProject(otherWorkspaceId, null, thirdProjectId);
    const rows = [active, archived, foreign].map((project) => ({
      id: project.id,
      workspaceId: project.workspaceId,
      name: project.name,
      isBillable: project.isBillable,
      archivedAt:
        project.archivedAt === null
          ? null
          : DateTime.toDateUtc(project.archivedAt),
    }));
    const dialect = new PgDialect();
    const drizzle = {
      select: () => ({
        from: () => ({
          where: (condition: SQL) => {
            const query = dialect.sqlToQuery(condition);
            const [selectedWorkspaceId] = query.params;
            const availableOnly = query.sql.includes("archived_at");

            return {
              execute: () =>
                Effect.succeed(
                  rows.filter(
                    (row) =>
                      row.workspaceId === selectedWorkspaceId &&
                      (!availableOnly || row.archivedAt === null)
                  )
                ),
            };
          },
        }),
      }),
    };
    const database = Database.of({
      drizzle: drizzle as never,
      pgPool: undefined as never,
      withTransaction: (effect) => effect,
    });
    const layer = projectQueriesLayer.pipe(
      Layer.provide(Layer.succeed(Database, database))
    );

    return Effect.gen(function* () {
      const queries = yield* ProjectQueries;

      assert.deepStrictEqual(
        yield* queries.available({ workspaceId, role: ownerRole }),
        [active]
      );
      assert.deepStrictEqual(
        yield* queries.all({ workspaceId, role: ownerRole }),
        [active, archived]
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect("authorizes query access before executing persistence", () => {
    const database = Database.of({
      drizzle: undefined as never,
      pgPool: undefined as never,
      withTransaction: (effect) => effect,
    });
    const layer = projectQueriesLayer.pipe(
      Layer.provide(Layer.succeed(Database, database))
    );

    return Effect.gen(function* () {
      const queries = yield* ProjectQueries;
      const result = yield* queries
        .all({ workspaceId, role: memberRole })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, AuthorizationDeniedError);
      }
    }).pipe(Effect.provide(layer));
  });
});
