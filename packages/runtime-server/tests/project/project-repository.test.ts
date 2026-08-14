import { assert, describe, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { ProjectId, RepositoryError, WorkspaceId } from "@recount/kernel";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  updateProject,
} from "@recount/project";
import type { SQL } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { PgDialect } from "drizzle-orm/pg-core";
import { Effect, Layer, Option, Result, Schema } from "effect";

import { ProjectRepositoryLayer } from "../../src/project/project-repository.ts";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000003");
const scope = { workspaceId } as const;
const project = Project.make({
  id: projectId,
  workspaceId,
  name: "Internal",
  isBillable: false,
});
const projectRow = {
  id: project.id,
  workspaceId: project.workspaceId,
  name: project.name,
  isBillable: project.isBillable,
};

const provideDatabase = (drizzle: unknown) =>
  ProjectRepositoryLayer.pipe(
    Layer.provide(
      Layer.succeed(Database, {
        /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
        drizzle: drizzle as never,
        /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
        pgPool: undefined as never,
        withTransaction: (effect) => effect,
      })
    )
  );

const insertFailureLayer = () => {
  const error = new EffectDrizzleQueryError({
    query: "insert into projects",
    params: [],
    cause: "database unavailable",
  });
  return provideDatabase({
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: () => ({ execute: () => Effect.fail(error) }),
        }),
      }),
    }),
  });
};

describe("PostgreSQL ProjectRepository", () => {
  it.effect("locks scoped reads for update", () => {
    let lock: unknown;
    const drizzle = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => ({
              for: (requestedLock: unknown) => {
                lock = requestedLock;
                return { execute: () => Effect.succeed([projectRow]) };
              },
            }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* ProjectRepository;
      yield* repository.findById({ scope, projectId });

      assert.strictEqual(lock, "update");
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("maps a conflicting Project ID to already exists", () => {
    let conflictTarget: unknown;
    const drizzle = {
      insert: () => ({
        values: () => ({
          onConflictDoNothing: ({ target }: { target: unknown }) => {
            conflictTarget = target;
            return {
              returning: () => ({ execute: () => Effect.succeed([]) }),
            };
          },
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* ProjectRepository;
      const result = yield* repository
        .insert({ scope, project })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, ProjectAlreadyExistsError);
      }
      assert.strictEqual(conflictTarget, projectsTable.id);
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect(
    "maps unexpected insert failures to RepositoryError.Unexpected",
    () =>
      Effect.gen(function* () {
        const repository = yield* ProjectRepository;
        const result = yield* repository
          .insert({ scope, project })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, RepositoryError.Unexpected);
        }
      }).pipe(Effect.provide(insertFailureLayer()))
  );

  it.effect(
    "returns none for missing scoped reads and fails missing updates",
    () => {
      const drizzle = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: () => ({
                for: () => ({ execute: () => Effect.succeed([]) }),
              }),
            }),
          }),
        }),
        update: () => ({
          set: () => ({
            where: () => ({
              returning: () => ({ execute: () => Effect.succeed([]) }),
            }),
          }),
        }),
      };

      return Effect.gen(function* () {
        const repository = yield* ProjectRepository;
        const maybeProject = yield* repository.findById({ scope, projectId });
        const updated = yield* repository
          .update({
            scope,
            project: updateProject(project, { name: "Updated" }),
          })
          .pipe(Effect.result);

        assert.isTrue(Option.isNone(maybeProject));
        assert.isTrue(Result.isFailure(updated));
        if (Result.isFailure(updated)) {
          assert.instanceOf(updated.failure, ProjectNotFoundError);
        }
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

  it.effect("scopes SQL and persists mutable fields", () => {
    const dialect = new PgDialect();
    const queries: Array<ReadonlyArray<unknown>> = [];
    let update: unknown;
    const capture = (condition: SQL) => {
      queries.push(dialect.sqlToQuery(condition).params);
      return Effect.succeed([projectRow]);
    };
    const drizzle = {
      select: () => ({
        from: () => ({
          where: (condition: SQL) => ({
            limit: () => ({
              for: () => ({ execute: () => capture(condition) }),
            }),
          }),
        }),
      }),
      update: () => ({
        set: (value: unknown) => {
          update = value;
          return {
            where: (condition: SQL) => ({
              returning: () => ({ execute: () => capture(condition) }),
            }),
          };
        },
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* ProjectRepository;
      const maybeProject = yield* repository.findById({ scope, projectId });
      const updated = yield* repository.update({
        scope,
        project: updateProject(project, { isBillable: true }),
      });

      assert.isTrue(Option.isSome(maybeProject));
      if (Option.isSome(maybeProject)) {
        assert.isTrue(Schema.is(Project)(maybeProject.value));
      }
      assert.isTrue(Schema.is(Project)(updated));
      assert.deepStrictEqual(queries, [
        [projectId, workspaceId],
        [projectId, workspaceId],
      ]);
      assert.deepStrictEqual(update, { name: "Internal", isBillable: true });
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("rejects inserts outside the explicit Workspace before SQL", () => {
    let inserts = 0;
    const drizzle = {
      insert: () => {
        inserts += 1;
        return {};
      },
    };
    const foreignProject = Project.make({
      ...projectRow,
      workspaceId: otherWorkspaceId,
    });

    return Effect.gen(function* () {
      const repository = yield* ProjectRepository;
      const result = yield* repository
        .insert({ scope, project: foreignProject })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, RepositoryError.Unexpected);
      }
      assert.strictEqual(inserts, 0);
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });
});
