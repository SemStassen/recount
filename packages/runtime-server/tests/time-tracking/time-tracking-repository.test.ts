import { assert, describe, it } from "@effect/vitest";
import {
  RepositoryError,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import { Database } from "@recount/db";
import {
  TimeEntry,
  Timer,
  TimerAlreadyRunningError,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import type { SQL } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { PgDialect } from "drizzle-orm/pg-core";
import { DateTime, Effect, Layer, Option, Result, Schema } from "effect";
import * as SqlError from "effect/unstable/sql/SqlError";

import { makeTimeTrackingRepository } from "../../src/time-tracking/time-tracking-repository";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const scope = { workspaceId, workspaceMemberId };
const trackedTimeId = decode(TrackedTimeId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
const timer = Timer.make({
  id: trackedTimeId,
  workspaceId,
  workspaceMemberId,
  projectId: null,
  startedAt,
});
const timeEntry = decode(TimeEntry.schema)({
  _tag: "TimeEntry",
  id: trackedTimeId,
  workspaceId,
  workspaceMemberId,
  projectId: null,
  startedAt,
  stoppedAt,
});
const databaseRow = (stoppedAtValue: Date | null) => ({
  id: trackedTimeId,
  workspaceId,
  workspaceMemberId,
  projectId: null,
  startedAt: DateTime.toDateUtc(startedAt),
  stoppedAt: stoppedAtValue,
});

interface CapturedQuery {
  readonly lock: string | undefined;
  readonly operation: string;
  readonly params: ReadonlyArray<unknown>;
  readonly sql: string;
}

const assertScopedQueries = (queries: ReadonlyArray<CapturedQuery>) => {
  assert.lengthOf(queries, 7);
  assert.strictEqual(queries[0]?.operation, "select");
  assert.strictEqual(queries[0]?.lock, "update");
  assert.deepStrictEqual(queries[0]?.params, [
    trackedTimeId,
    workspaceId,
    workspaceMemberId,
  ]);
  assert.strictEqual(queries[1]?.operation, "select");
  assert.strictEqual(queries[1]?.lock, "update");
  assert.deepStrictEqual(queries[1]?.params, [workspaceId, workspaceMemberId]);
  assert.include(queries[1]?.sql, "stopped_at");
  for (const query of queries.slice(2)) {
    assert.deepStrictEqual(query.params, [
      trackedTimeId,
      workspaceId,
      workspaceMemberId,
    ]);
  }
  assert.isUndefined(queries[2]?.lock);
  assert.include(queries[2]?.sql, "stopped_at");
  assert.strictEqual(queries[3]?.operation, "select");
  assert.strictEqual(queries[3]?.lock, "update");
  assert.isUndefined(queries[4]?.lock);
  assert.include(queries[4]?.sql, "stopped_at");
  assert.strictEqual(queries[5]?.operation, "delete");
  assert.isUndefined(queries[5]?.lock);
  assert.include(queries[5]?.sql, "stopped_at");
  assert.strictEqual(queries[6]?.operation, "select");
  assert.strictEqual(queries[6]?.lock, "update");
};

const provideDatabase = (drizzle: unknown) =>
  Layer.effect(TimeTrackingRepository, makeTimeTrackingRepository).pipe(
    Layer.provide(
      Layer.succeed(
        Database,
        Database.of({
          /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
          drizzle: drizzle as never,
          /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
          pgPool: undefined as never,
          withTransaction: (effect) => effect,
        })
      )
    )
  );

const insertFailureLayer = (
  constraint: string,
  driverConstraint: string = constraint
) => {
  const reason = new SqlError.UniqueViolation({
    cause: { constraint: driverConstraint },
    constraint,
    message: "duplicate key",
    operation: "execute",
  });
  const error = new EffectDrizzleQueryError({
    query: "insert into tracked_time",
    params: [],
    cause: new SqlError.SqlError({ reason }),
  });
  const drizzle = {
    insert: () => ({
      values: () => ({
        returning: () => ({ execute: () => Effect.fail(error) }),
      }),
    }),
  };
  return provideDatabase(drizzle);
};

describe("PostgreSQL TimeTrackingRepository", () => {
  it.effect("exposes the authoritative repository methods", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;

      assert.strictEqual(typeof repository.get, "function");
      assert.strictEqual(typeof repository.findRunning, "function");
      assert.strictEqual(typeof repository.insertTimer, "function");
      assert.strictEqual(typeof repository.insertTimeEntry, "function");
      assert.strictEqual(typeof repository.completeTimer, "function");
      assert.strictEqual(typeof repository.updateTimeEntry, "function");
      assert.strictEqual(typeof repository.deleteTimeEntry, "function");
    }).pipe(Effect.provide(provideDatabase({})))
  );

  it.effect("scopes writes and locks get and findRunning queries", () => {
    const queries: Array<CapturedQuery> = [];
    const dialect = new PgDialect();
    const execute = (operation: string, condition: SQL, lock?: string) => {
      const query = dialect.sqlToQuery(condition);
      queries.push({ lock, operation, params: query.params, sql: query.sql });
      return Effect.succeed([]);
    };
    const drizzle = {
      delete: () => ({
        where: (condition: SQL) => ({
          returning: () => ({ execute: () => execute("delete", condition) }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: (condition: SQL) => ({
            limit: () => ({
              for: (lock: string) => ({
                execute: () => execute("select", condition, lock),
              }),
            }),
          }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: (condition: SQL) => ({
            returning: () => ({ execute: () => execute("update", condition) }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const missing = yield* repository
        .get({ scope, trackedTimeId })
        .pipe(Effect.result);
      const running = yield* repository.findRunning({ scope });
      const completion = yield* repository
        .completeTimer({ scope, timeEntry })
        .pipe(Effect.result);
      const update = yield* repository
        .updateTimeEntry({
          scope,
          trackedTimeId,
          patch: TimeEntry.patch.make({ stoppedAt }),
        })
        .pipe(Effect.result);
      const deleted = yield* repository
        .deleteTimeEntry({ scope, trackedTimeId })
        .pipe(Effect.result);

      for (const result of [missing, completion, update, deleted]) {
        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, TrackedTimeNotFoundError);
        }
      }
      assert.deepStrictEqual(running, Option.none());
      assertScopedQueries(queries);
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("keeps get as the domain union and delete as a Time Entry", () => {
    const drizzle = {
      delete: () => ({
        where: () => ({
          returning: () => ({
            execute: () =>
              Effect.succeed([databaseRow(DateTime.toDateUtc(stoppedAt))]),
          }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => ({
              for: () => ({
                execute: () => Effect.succeed([databaseRow(null)]),
              }),
            }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const selected = yield* repository.get({ scope, trackedTimeId });
      const deleted = yield* repository.deleteTimeEntry({
        scope,
        trackedTimeId,
      });

      assert.instanceOf(selected, Timer);
      assert.isFalse("stoppedAt" in selected);
      assert.isTrue(Schema.is(TimeEntry.schema)(deleted));
      assert.strictEqual(
        DateTime.toEpochMillis(deleted.stoppedAt),
        DateTime.toEpochMillis(stoppedAt)
      );
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("maps an impossible persisted interval to RepositoryError", () => {
    const drizzle = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => ({
              for: () => ({
                execute: () =>
                  Effect.succeed([
                    databaseRow(new Date("2026-07-20T08:59:59Z")),
                  ]),
              }),
            }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const result = yield* repository
        .get({ scope, trackedTimeId })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, RepositoryError);
      }
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect(
    "rejects both variants outside the explicit ownership scope",
    () => {
      let inserts = 0;
      const drizzle = {
        insert: () => {
          inserts += 1;
          return {};
        },
      };
      const otherWorkspaceId = decode(WorkspaceId)(
        "01890f47-7c00-7000-8000-000000000004"
      );
      const otherScope = { workspaceId: otherWorkspaceId, workspaceMemberId };

      return Effect.gen(function* () {
        const repository = yield* TimeTrackingRepository;
        const timerResult = yield* repository
          .insertTimer({ scope: otherScope, timer })
          .pipe(Effect.result);
        const timeEntryResult = yield* repository
          .insertTimeEntry({ scope: otherScope, timeEntry })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(timerResult));
        if (Result.isFailure(timerResult)) {
          assert.instanceOf(timerResult.failure, RepositoryError);
        }
        assert.isTrue(Result.isFailure(timeEntryResult));
        if (Result.isFailure(timeEntryResult)) {
          assert.instanceOf(timeEntryResult.failure, RepositoryError);
        }
        assert.strictEqual(inserts, 0);
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

  it.effect("maps primary key conflicts for both insert variants", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const timerResult = yield* repository
        .insertTimer({ scope, timer })
        .pipe(Effect.result);
      const timeEntryResult = yield* repository
        .insertTimeEntry({ scope, timeEntry })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(timerResult));
      if (Result.isFailure(timerResult)) {
        assert.instanceOf(timerResult.failure, TrackedTimeAlreadyExistsError);
      }
      assert.isTrue(Result.isFailure(timeEntryResult));
      if (Result.isFailure(timeEntryResult)) {
        assert.instanceOf(
          timeEntryResult.failure,
          TrackedTimeAlreadyExistsError
        );
      }
    }).pipe(Effect.provide(insertFailureLayer("tracked_time_pkey")))
  );

  it.effect("maps the running Timer index only for Timer inserts", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const timerResult = yield* repository
        .insertTimer({ scope, timer })
        .pipe(Effect.result);
      const timeEntryResult = yield* repository
        .insertTimeEntry({ scope, timeEntry })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(timerResult));
      if (Result.isFailure(timerResult)) {
        assert.instanceOf(timerResult.failure, TimerAlreadyRunningError);
      }
      assert.isTrue(Result.isFailure(timeEntryResult));
      if (Result.isFailure(timeEntryResult)) {
        assert.instanceOf(timeEntryResult.failure, RepositoryError);
      }
    }).pipe(
      Effect.provide(
        insertFailureLayer(
          "unknown",
          "tracked_time_one_running_timer_per_member"
        )
      )
    )
  );

  it.effect("leaves unrelated unique violations as RepositoryError", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const result = yield* repository
        .insertTimer({ scope, timer })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, RepositoryError);
      }
    }).pipe(Effect.provide(insertFailureLayer("some_other_unique_index")))
  );

  it.effect("completes a Timer with a non-null timestamp", () => {
    let update: unknown;
    const drizzle = {
      update: () => ({
        set: (value: unknown) => {
          update = value;
          return {
            where: () => ({
              returning: () => ({
                execute: () =>
                  Effect.succeed([databaseRow(DateTime.toDateUtc(stoppedAt))]),
              }),
            }),
          };
        },
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const completed = yield* repository.completeTimer({
        scope,
        timeEntry,
      });

      assert.isTrue(Schema.is(TimeEntry.schema)(completed));
      assert.deepStrictEqual(update, {
        stoppedAt: DateTime.toDateUtc(stoppedAt),
      });
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect(
    "returns an existing Time Entry when completion updates no rows",
    () => {
      const laterStoppedAt = DateTime.makeUnsafe("2026-07-20T11:00:00Z");
      const drizzle = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: () => ({
                for: () => ({
                  execute: () =>
                    Effect.succeed([
                      databaseRow(DateTime.toDateUtc(stoppedAt)),
                    ]),
                }),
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
        const repository = yield* TimeTrackingRepository;
        const completed = yield* repository.completeTimer({
          scope,
          timeEntry: yield* TimeEntry.create({
            id: timeEntry.id,
            workspaceId: timeEntry.workspaceId,
            workspaceMemberId: timeEntry.workspaceMemberId,
            projectId: timeEntry.projectId,
            startedAt: timeEntry.startedAt,
            stoppedAt: laterStoppedAt,
          }),
        });

        assert.isTrue(Schema.is(TimeEntry.schema)(completed));
        assert.strictEqual(completed.id, trackedTimeId);
        assert.strictEqual(
          DateTime.toEpochMillis(completed.stoppedAt),
          DateTime.toEpochMillis(stoppedAt)
        );
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

  it.effect("rejects deleting a Timer at the repository boundary", () => {
    const drizzle = {
      delete: () => ({
        where: () => ({
          returning: () => ({ execute: () => Effect.succeed([]) }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => ({
              for: () => ({
                execute: () => Effect.succeed([databaseRow(null)]),
              }),
            }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const result = yield* repository
        .deleteTimeEntry({ scope, trackedTimeId })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, RepositoryError);
      }
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("maps unexpected result variants to RepositoryError", () => {
    const drizzle = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => ({
              for: () => ({
                execute: () =>
                  Effect.succeed([databaseRow(DateTime.toDateUtc(stoppedAt))]),
              }),
            }),
          }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: () => ({
              execute: () => Effect.succeed([databaseRow(null)]),
            }),
          }),
        }),
      }),
    };

    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const running = yield* repository
        .findRunning({ scope })
        .pipe(Effect.result);
      const updated = yield* repository
        .updateTimeEntry({
          scope,
          trackedTimeId,
          patch: TimeEntry.patch.make({ projectId: null }),
        })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(running));
      if (Result.isFailure(running)) {
        assert.instanceOf(running.failure, RepositoryError);
      }
      assert.isTrue(Result.isFailure(updated));
      if (Result.isFailure(updated)) {
        assert.instanceOf(updated.failure, RepositoryError);
      }
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });
});
