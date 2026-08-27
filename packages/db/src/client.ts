import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect";
import type { Config } from "effect";
import { Context, Layer, Effect, Schema, Redacted } from "effect";
import * as SqlError from "effect/unstable/sql/SqlError";
import { Pool, types } from "pg";

/**
 * Raw node-postgres pool.
 *
 * This is infrastructure-level and can be consumed by integrations such as
 * Better Auth that specifically require a `pg.Pool`.
 */
export class PgPool extends Context.Service<PgPool, Pool>()(
  "@recount/db/PgPool"
) {
  static readonly layer = ({
    connectionString,
  }: {
    connectionString: Redacted.Redacted;
  }) =>
    Layer.effect(
      PgPool,
      Effect.gen(function* () {
        const pool = yield* Effect.acquireRelease(
          Effect.sync(
            () =>
              new Pool({ connectionString: Redacted.value(connectionString) })
          ),
          (acquiredPool) =>
            Effect.promise(async () => {
              await acquiredPool.end();
            })
        );

        return PgPool.of(pool);
      })
    );

  static readonly layerFromConfig = ({
    connectionString,
  }: {
    connectionString: Config.Config<Redacted.Redacted>;
  }) =>
    Layer.unwrap(
      Effect.gen(function* () {
        const resolvedConnectionString = yield* connectionString;

        return PgPool.layer({
          connectionString: resolvedConnectionString,
        });
      })
    );
}

const PgClientLayer = PgClient.layerFrom(
  Effect.gen(function* () {
    const pool = yield* PgPool;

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

/**
 * Both node-postgres and PGlite Drizzle adapters implement this PostgreSQL
 * query interface. Their concrete types differ only by their driver client.
 */
type DrizzleDb = PgEffectDatabase<
  PgDrizzle.EffectPgQueryEffectHKT,
  PgDrizzle.EffectPgQueryResultHKT
>;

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
  static readonly layerFromDrizzle = <E, R>(
    makeDrizzle: Effect.Effect<DrizzleDb, E, R>
  ) =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const drizzle = yield* makeDrizzle;

        return Database.of({
          drizzle,
          withTransaction: (effect) =>
            drizzle
              .transaction(() => effect)
              .pipe(Effect.mapError(mapTransactionError)),
        });
      })
    );

  static readonly layer = Database.layerFromDrizzle(
    PgDrizzle.make().pipe(Effect.provide(PgDrizzle.DefaultServices))
  ).pipe(Layer.provide(PgClientLayer));
}
