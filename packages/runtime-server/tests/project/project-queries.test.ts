import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
/* oxlint-disable typescript/no-unsafe-type-assertion */
import { ProjectId, RepositoryError, WorkspaceId } from "@recount/kernel";
import { Project } from "@recount/project";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Effect, Layer, Result, Schema } from "effect";

import { ProjectQueries } from "../../src/project/project-queries.ts";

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
const scope = { workspaceId } as const;
const otherScope = { workspaceId: otherWorkspaceId } as const;
const makeProject = (
  projectWorkspaceId: Project["workspaceId"],
  id: Project["id"] = projectId
) =>
  decode(Project)({
    id,
    workspaceId: projectWorkspaceId,
    name: "Internal",
    isBillable: false,
  });

describe(ProjectQueries, () => {
  it.effect("uses the explicit Workspace for every execution", () => {
    const local = makeProject(workspaceId);
    const foreign = makeProject(otherWorkspaceId, secondProjectId);
    const projects = [local, foreign];
    const queries = ProjectQueries.of({
      list: ({ scope: selectedScope }) =>
        Effect.succeed(
          projects.filter(
            (project) => project.workspaceId === selectedScope.workspaceId
          )
        ),
    });
    return Effect.gen(function* () {
      assert.deepStrictEqual(yield* queries.list({ scope }), [local]);
      assert.deepStrictEqual(yield* queries.list({ scope: otherScope }), [
        foreign,
      ]);
    });
  });

  it.effect("filters concrete queries by Workspace", () => {
    const first = makeProject(workspaceId);
    const second = makeProject(workspaceId, secondProjectId);
    const foreign = makeProject(otherWorkspaceId, thirdProjectId);
    const rows = [first, second, foreign].map((project) => ({
      id: project.id,
      workspaceId: project.workspaceId,
      name: project.name,
      isBillable: project.isBillable,
    }));
    const dialect = new PgDialect();
    const drizzle = {
      select: () => ({
        from: () => ({
          where: (condition: SQL) => {
            const query = dialect.sqlToQuery(condition);
            const [selectedWorkspaceId] = query.params;
            const selected = rows.filter(
              (row) => row.workspaceId === selectedWorkspaceId
            );
            return { execute: () => Effect.succeed(selected) };
          },
        }),
      }),
    };
    const database = Database.of({
      drizzle: drizzle as never,
      pgPool: undefined as never,
      withTransaction: (effect) => effect,
    });
    const layer = ProjectQueries.layer.pipe(
      Layer.provide(Layer.succeed(Database, database))
    );

    return Effect.gen(function* () {
      const queries = yield* ProjectQueries;

      assert.deepStrictEqual(yield* queries.list({ scope }), [first, second]);
      assert.deepStrictEqual(yield* queries.list({ scope: otherScope }), [
        foreign,
      ]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("maps malformed Project rows to RepositoryError.Unexpected", () => {
    const result = {
      execute: () =>
        Effect.succeed([
          {
            id: projectId,
            workspaceId,
            name: null,
            isBillable: false,
          },
        ]),
    };
    const database = Database.of({
      drizzle: {
        select: () => ({
          from: () => ({
            where: () => result,
          }),
        }),
      } as never,
      pgPool: undefined as never,
      withTransaction: (effect) => effect,
    });
    const layer = ProjectQueries.layer.pipe(
      Layer.provide(Layer.succeed(Database, database))
    );

    return Effect.gen(function* () {
      const queries = yield* ProjectQueries;
      const queried = yield* queries.list({ scope }).pipe(Effect.result);

      assert.isTrue(Result.isFailure(queried));
      if (Result.isFailure(queried)) {
        assert.instanceOf(queried.failure, RepositoryError.Unexpected);
      }
    }).pipe(Effect.provide(layer));
  });
});
