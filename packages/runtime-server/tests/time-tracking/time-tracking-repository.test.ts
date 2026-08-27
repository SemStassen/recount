import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
import {
  ProjectId,
  RepositoryError,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { ProjectNotFoundError } from "@recount/project";
import {
  TimeEntry,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
  Timer,
  isTimer,
  isTimeEntry,
} from "@recount/time-tracking";
import type { StartTimerCommand } from "@recount/time-tracking";
import type { SQL } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { PgDialect } from "drizzle-orm/pg-core";
import { DateTime, Effect, Layer, Option, Result, Schema } from "effect";
import * as SqlError from "effect/unstable/sql/SqlError";

import { TimeTrackingRepositoryLayer } from "../../src/time-tracking/time-entry-repository.ts";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const scope = { workspaceId, workspaceMemberId };
const timeRecordId = decode(TimeRecordId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000004");
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
const startTimer = (
  timerScope: typeof scope,
  command: StartTimerCommand
): Timer =>
  Timer.make({
    ...command,
    workspaceId: timerScope.workspaceId,
    workspaceMemberId: timerScope.workspaceMemberId,
  });
const timer = startTimer(scope, {
  id: timeRecordId,
  projectId: null,
  startedAt,
});
const timeEntry = decode(TimeEntry)({
  _tag: "TimeEntry",
  id: timeRecordId,
  workspaceId,
  workspaceMemberId,
  projectId: null,
  startedAt,
  stoppedAt,
});
const databaseRow = (stoppedAtValue: Date | null) => ({
  id: timeRecordId,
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
  assert.lengthOf(queries, 5);
  assert.strictEqual(queries[0]?.operation, "select");
  assert.strictEqual(queries[0]?.lock, "update");
  assert.deepStrictEqual(queries[0]?.params, [
    timeRecordId,
    workspaceId,
    workspaceMemberId,
  ]);
  assert.strictEqual(queries[1]?.operation, "select");
  assert.strictEqual(queries[1]?.lock, "update");
  assert.deepStrictEqual(queries[1]?.params, [workspaceId, workspaceMemberId]);
  assert.include(queries[1]?.sql, "stopped_at");
  for (const query of queries.slice(2)) {
    assert.deepStrictEqual(query.params.slice(-3), [
      timeRecordId,
      workspaceId,
      workspaceMemberId,
    ]);
    assert.isUndefined(query.lock);
  }
  assert.strictEqual(queries[2]?.operation, "update");
  assert.strictEqual(queries[3]?.operation, "update");
  assert.strictEqual(queries[4]?.operation, "delete");
};

const provideDatabase = (drizzle: unknown) =>
  TimeTrackingRepositoryLayer.pipe(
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
    query: "insert into time_record",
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

const projectWorkspaceForeignKeyFailure = () => {
  const reason = new SqlError.ConstraintError({
    cause: { constraint: "time_record_project_workspace_fk" },
    message: "foreign key violation",
    operation: "execute",
  });
  return new EffectDrizzleQueryError({
    query: "insert into time_record",
    params: [],
    cause: new SqlError.SqlError({ reason }),
  });
};

describe("PostgreSQL TimeTrackingRepository", () => {
  it.effect("exposes the authoritative repository methods", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;

      assert.strictEqual(typeof repository.findById, "function");
      assert.strictEqual(typeof repository.findTimer, "function");
      assert.strictEqual(typeof repository.insert, "function");
      assert.strictEqual(typeof repository.update, "function");
      assert.strictEqual(typeof repository.delete, "function");
    }).pipe(Effect.provide(provideDatabase({})))
  );

  it.effect("scopes writes and locks findById and findTimer queries", () => {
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
      const maybeMissingTimeRecord = yield* repository.findById({
        scope,
        timeRecordId,
      });
      const running = yield* repository.findTimer({ scope });
      const stop = yield* repository
        .update({ scope, timeRecord: timeEntry })
        .pipe(Effect.result);
      const update = yield* repository
        .update({ scope, timeRecord: timeEntry })
        .pipe(Effect.result);
      const deleted = yield* repository
        .delete({ scope, timeRecord: timeEntry })
        .pipe(Effect.result);

      assert.isTrue(Option.isNone(maybeMissingTimeRecord));
      for (const result of [stop, update, deleted]) {
        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.is(TimeRecordNotFoundError)(result.failure));
        }
      }
      assert.deepStrictEqual(running, Option.none());
      assertScopedQueries(queries);
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect(
    "keeps findById as the domain union and delete as a Time Entry",
    () => {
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
        const maybeTimeRecord = yield* repository.findById({
          scope,
          timeRecordId,
        });
        const deleted = yield* repository.delete({
          scope,
          timeRecord: timeEntry,
        });

        assert.isTrue(Option.isSome(maybeTimeRecord));
        if (Option.isNone(maybeTimeRecord)) {
          assert.fail("Expected a Time Record");
        }
        assert.isTrue(isTimer(maybeTimeRecord.value));
        assert.isFalse("stoppedAt" in maybeTimeRecord.value);
        assert.isTrue(isTimeEntry(deleted));
        if (!isTimeEntry(deleted)) {
          assert.fail("Expected a Time Entry");
        }
        assert.strictEqual(
          DateTime.toEpochMillis(deleted.stoppedAt),
          DateTime.toEpochMillis(stoppedAt)
        );
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

  it.effect(
    "maps an impossible persisted interval to RepositoryError.Unexpected",
    () => {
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
          .findById({ scope, timeRecordId })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, RepositoryError.Unexpected);
        }
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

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
          .insert({ scope: otherScope, timeRecord: timer })
          .pipe(Effect.result);
        const timeEntryResult = yield* repository
          .insert({ scope: otherScope, timeRecord: timeEntry })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(timerResult));
        if (Result.isFailure(timerResult)) {
          assert.instanceOf(timerResult.failure, RepositoryError.Unexpected);
        }
        assert.isTrue(Result.isFailure(timeEntryResult));
        if (Result.isFailure(timeEntryResult)) {
          assert.instanceOf(
            timeEntryResult.failure,
            RepositoryError.Unexpected
          );
        }
        assert.strictEqual(inserts, 0);
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );

  it.effect("maps a foreign Project reference to ProjectNotFoundError", () => {
    const error = projectWorkspaceForeignKeyFailure();
    const drizzle = {
      insert: () => ({
        values: () => ({
          returning: () => ({ execute: () => Effect.fail(error) }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: () => ({ execute: () => Effect.fail(error) }),
          }),
        }),
      }),
    };
    return Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const staleTimer = startTimer(scope, {
        id: timeRecordId,
        projectId,
        startedAt,
      });
      const entry = TimeEntry.make({
        _tag: timeEntry._tag,
        id: timeEntry.id,
        workspaceId: timeEntry.workspaceId,
        workspaceMemberId: timeEntry.workspaceMemberId,
        projectId,
        startedAt: timeEntry.startedAt,
        stoppedAt: timeEntry.stoppedAt,
      });
      const results = yield* Effect.all([
        repository
          .insert({ scope, timeRecord: staleTimer })
          .pipe(Effect.result),
        repository.update({ scope, timeRecord: entry }).pipe(Effect.result),
      ]);

      for (const result of results) {
        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
          assert.strictEqual(result.failure.projectId, projectId);
        }
      }
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect("maps primary key conflicts for both insert variants", () =>
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;
      const timerResult = yield* repository
        .insert({ scope, timeRecord: timer })
        .pipe(Effect.result);
      const timeEntryResult = yield* repository
        .insert({ scope, timeRecord: timeEntry })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(timerResult));
      if (Result.isFailure(timerResult)) {
        assert.instanceOf(timerResult.failure, RepositoryError.Unexpected);
      }
      assert.isTrue(Result.isFailure(timeEntryResult));
      if (Result.isFailure(timeEntryResult)) {
        assert.instanceOf(timeEntryResult.failure, RepositoryError.Unexpected);
      }
    }).pipe(Effect.provide(insertFailureLayer("time_record_pkey")))
  );

  it.effect(
    "maps running Timer constraint races to RepositoryError.Unexpected",
    () =>
      Effect.gen(function* () {
        const repository = yield* TimeTrackingRepository;
        const timerResult = yield* repository
          .insert({ scope, timeRecord: timer })
          .pipe(Effect.result);
        const timeEntryResult = yield* repository
          .insert({ scope, timeRecord: timeEntry })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(timerResult));
        if (Result.isFailure(timerResult)) {
          assert.instanceOf(timerResult.failure, RepositoryError.Unexpected);
        }
        assert.isTrue(Result.isFailure(timeEntryResult));
        if (Result.isFailure(timeEntryResult)) {
          assert.instanceOf(
            timeEntryResult.failure,
            RepositoryError.Unexpected
          );
        }
      }).pipe(
        Effect.provide(
          insertFailureLayer(
            "unknown",
            "time_record_one_running_timer_per_member"
          )
        )
      )
  );

  it.effect(
    "leaves unrelated unique violations as RepositoryError.Unexpected",
    () =>
      Effect.gen(function* () {
        const repository = yield* TimeTrackingRepository;
        const result = yield* repository
          .insert({ scope, timeRecord: timer })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, RepositoryError.Unexpected);
        }
      }).pipe(Effect.provide(insertFailureLayer("some_other_unique_index")))
  );

  it.effect("stops a Timer with a non-null timestamp", () => {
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
      const stopped = yield* repository.update({
        scope,
        timeRecord: timeEntry,
      });

      assert.isTrue(isTimeEntry(stopped));
      assert.deepStrictEqual(update, {
        projectId: null,
        startedAt: DateTime.toDateUtc(startedAt),
        stoppedAt: DateTime.toDateUtc(stoppedAt),
      });
    }).pipe(Effect.provide(provideDatabase(drizzle)));
  });

  it.effect(
    "maps an unexpected findTimer variant to RepositoryError.Unexpected",
    () => {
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
      };

      return Effect.gen(function* () {
        const repository = yield* TimeTrackingRepository;
        const running = yield* repository
          .findTimer({ scope })
          .pipe(Effect.result);
        assert.isTrue(Result.isFailure(running));
        if (Result.isFailure(running)) {
          assert.instanceOf(running.failure, RepositoryError.Unexpected);
        }
      }).pipe(Effect.provide(provideDatabase(drizzle)));
    }
  );
});
