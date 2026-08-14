import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { Config, Context, Layer, Effect, Redacted, Schema } from "effect";
import * as SqlError from "effect/unstable/sql/SqlError";
import { Pool, types } from "pg";

export const NodePgClientLayer = PgClient.layerFrom(
  Effect.gen(function* () {
    const databaseUrl = yield* Config.redacted("DATABASE_URL");

    const pool = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Pool({
            connectionString: Redacted.value(databaseUrl),
          })
      ),
      (poolToClose) =>
        Effect.promise(async () => {
          await poolToClose.end();
        })
    );

    const dateTimeTypeIds = new Set([
      1184, 1114, 1082, 1186, 1231, 1115, 1185, 1187, 1182,
    ]);

    return yield* PgClient.fromPool({
      acquire: Effect.succeed(pool),
      types: {
        getTypeParser: (typeId, format) => {
          if (dateTimeTypeIds.has(typeId)) {
            return (val: unknown) => val;
          }

          /* oxlint-disable-next-line typescript/no-unsafe-return */
          return types.getTypeParser(typeId, format);
        },
      },
    });
  })
);

type DrizzleDb = PgDrizzle.EffectPgDatabase;

type WithTransaction = <A, E, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.Effect<A, E | DatabaseError, R>;

export class DatabaseError extends Schema.TaggedError<DatabaseError>()(
  "db/DatabaseError",
  { cause: Schema.Unknown }
) {}

const mapTransactionError = <E>(error: E | SqlError.SqlError) =>
  SqlError.isSqlError(error) ? new DatabaseError({ cause: error }) : error;

export class Database extends Context.Service<
  Database,
  {
    drizzle: DrizzleDb;
    withTransaction: WithTransaction;
  }
>()("@recount/db/Database") {
  static readonly layer = Layer.effect(
    Database,
    Effect.gen(function* () {
      const db = yield* PgDrizzle.make().pipe(
        Effect.provide(PgDrizzle.DefaultServices)
      );

      return Database.of({
        drizzle: db,
        withTransaction: (effect) =>
          db
            .transaction(() => effect)
            .pipe(Effect.mapError(mapTransactionError)),
      });
    })
  );
}
