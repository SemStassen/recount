import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
import { SessionRepository } from "@recount/identity";
import {
  RepositoryError,
  SessionId,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import type { SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Effect, Layer, Result, Schema } from "effect";

import { SessionRepositoryLayer } from "../../src/identity/session-repository.ts";

const decode = Schema.decodeUnknownSync;
const sessionId = decode(SessionId)("01890f47-7c00-7000-8000-000000000001");
const userId = decode(UserId)("01890f47-7c00-7000-8000-000000000002");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000003");

const provideDatabase = (drizzle: unknown) =>
  SessionRepositoryLayer.pipe(
    Layer.provide(
      Layer.succeed(
        Database,
        Database.of({
          /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
          drizzle: drizzle as never,
          withTransaction: (effect) => effect,
        })
      )
    )
  );

describe("PostgreSQL SessionRepository", () => {
  it.effect("updates only the session owner's Workspace membership", () => {
    let membershipCondition: SQL | undefined;
    let updateCondition: SQL | undefined;
    let values: unknown;

    const drizzle = {
      select: () => ({
        from: () => ({
          where: (condition: SQL) => {
            membershipCondition = condition;
            return sql`select 1`;
          },
        }),
      }),
      update: () => ({
        set: (updatedValues: unknown) => {
          values = updatedValues;
          return {
            where: (condition: SQL) => {
              updateCondition = condition;
              return {
                returning: () => ({
                  execute: () => Effect.succeed([{ id: sessionId }]),
                }),
              };
            },
          };
        },
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* SessionRepository;
      yield* repository.setLastActiveWorkspace({
        id: sessionId,
        userId,
        workspaceId,
      });

      assert.deepStrictEqual(values, { lastActiveWorkspaceId: workspaceId });
      if (membershipCondition === undefined || updateCondition === undefined) {
        throw new Error("Expected Workspace membership and session conditions");
      }

      const dialect = new PgDialect();
      const membershipQuery = dialect.sqlToQuery(membershipCondition);
      const updateQuery = dialect.sqlToQuery(updateCondition);

      assert.include(membershipQuery.sql, '"workspace_members"."user_id"');
      assert.include(membershipQuery.sql, '"workspace_members"."workspace_id"');
      assert.deepStrictEqual(membershipQuery.params, [userId, workspaceId]);
      assert.include(updateQuery.sql, '"sessions"."id"');
      assert.include(updateQuery.sql, '"sessions"."user_id"');
      assert.include(updateQuery.sql.toLowerCase(), "exists");
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("fails when the session owner is not a Workspace member", () => {
    const drizzle = {
      select: () => ({
        from: () => ({
          where: () => sql`select 1`,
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
      const repository = yield* SessionRepository;
      const result = yield* repository
        .setLastActiveWorkspace({ id: sessionId, userId, workspaceId })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, RepositoryError.Unexpected);
      }
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });
});
