import { BunServices } from "@effect/platform-bun";
import { Database } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  applyMigrations,
  MigrationError,
  readMigrationRecords,
} from "alchemy/SQL/Migrations/index";
import type { SqlExecutor } from "alchemy/SQL/Migrations/index";
import { Effect, Layer } from "effect";
import { describe, expect, it } from "vite-plus/test";

const migrationsDir = `${import.meta.dirname}/../../packages/db/migrations`;

const databaseLayer = Layer.mergeAll(BunServices.layer, pgliteDatabaseLayer);

const migrationExecutor = Effect.gen(function* () {
  const database = yield* Database;

  return {
    dialect: "postgres",
    query: (query) =>
      database.drizzle
        .execute(query, "objects")
        .pipe(
          Effect.mapError(
            (cause) =>
              new MigrationError({ message: "Migration query failed", cause })
          )
        ),
    batch: (statements) =>
      database.drizzle
        .transaction(() =>
          Effect.forEach(
            statements,
            (statement) => database.drizzle.execute(statement),
            {
              concurrency: 1,
              discard: true,
            }
          )
        )
        .pipe(
          Effect.mapError(
            (cause) =>
              new MigrationError({
                message: "Migration transaction failed",
                cause,
              })
          )
        ),
  } satisfies SqlExecutor;
});

describe("Alchemy applies manually generated migrations", () => {
  it("applies the checked-in directory to a fresh database exactly once", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const database = yield* Database;
        yield* database.drizzle.execute("DROP SCHEMA public CASCADE");
        yield* database.drizzle.execute("CREATE SCHEMA public");
        const executor = yield* migrationExecutor;
        const records = yield* readMigrationRecords(migrationsDir);

        const apply = applyMigrations({
          resolved: { dir: migrationsDir, table: "__drizzle_migrations__" },
          executor,
        });

        yield* apply;
        yield* apply;

        const history = yield* executor.query(
          "SELECT name FROM public.__drizzle_migrations__ ORDER BY name"
        );

        expect(history.map((row) => row.name)).toStrictEqual(
          records.map((record) => record.name)
        );

        const tables = yield* executor.query(
          "SELECT to_regclass('public.users') AS users"
        );

        expect(tables[0]?.users).toBe("users");
      }).pipe(Effect.provide(databaseLayer))
    );
  }, 60_000);

  it("reuses existing Drizzle history without replaying migrations or making another tracking table", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const executor = yield* migrationExecutor;

        // The shared harness uses Drizzle's default schema; deployment uses public.
        yield* executor.query(
          "ALTER TABLE drizzle.__drizzle_migrations__ SET SCHEMA public"
        );

        const before = yield* executor.query(
          "SELECT name, hash FROM public.__drizzle_migrations__ ORDER BY name"
        );

        yield* applyMigrations({
          resolved: { dir: migrationsDir, table: "__drizzle_migrations__" },
          executor,
        });

        const after = yield* executor.query(
          "SELECT name, hash FROM public.__drizzle_migrations__ ORDER BY name"
        );

        expect(after).toStrictEqual(before);

        const tables = yield* executor.query(
          "SELECT to_regclass('public.__alchemy_migrations') AS alchemy"
        );

        expect(tables[0]?.alchemy).toBeNull();
      }).pipe(Effect.provide(databaseLayer))
    );
  }, 60_000);
});
