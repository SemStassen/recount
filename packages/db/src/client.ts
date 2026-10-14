import { PgClient } from "@effect/sql-pg";
import { Transaction } from "@recount/kernel";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect";
import { Context, Layer, Effect, Redacted, Schema } from "effect";
import * as SqlError from "effect/sql/SqlError";
import { Pool } from "pg";

const PostgresUrlString = Schema.String.check(
  Schema.makeFilter(
    (value) => {
      const url = URL.parse(value);

      return url?.protocol === "postgres:" || url?.protocol === "postgresql:";
    },
    { message: "Expected a PostgreSQL connection URL" }
  )
);

const DatabaseOptions = Schema.Struct({
  connectionString: Schema.Redacted(PostgresUrlString),
});

export type DatabaseOptions = typeof DatabaseOptions.Encoded;

/**
 * Raw node-postgres pool.
 *
 * This is infrastructure-level and can be consumed by integrations such as
 * Better Auth that specifically require a `pg.Pool`.
 */
export class PgPool extends Context.Service<PgPool, Pool>()(
  "@recount/db/PgPool"
) {
  static readonly layer = (options: DatabaseOptions) =>
    Layer.effect(
      PgPool,
      Effect.gen(function* () {
        const config = yield* Schema.decodeEffect(DatabaseOptions)(options);

        const pool = yield* Effect.acquireRelease(
          Effect.sync(
            () =>
              new Pool({
                connectionString: Redacted.value(config.connectionString),
              })
          ),
          (acquiredPool) =>
            Effect.promise(async () => {
              await acquiredPool.end();
            })
        );

        return PgPool.of(pool);
      })
    );
}

/**
 * Both native PostgreSQL and PGlite Drizzle adapters implement this PostgreSQL
 * query interface. Their concrete types differ only by their driver client.
 */
type DrizzleDb = PgEffectDatabase<
  PgDrizzle.EffectPgQueryEffectHKT,
  PgDrizzle.EffectPgQueryResultHKT
>;

export const DatabaseTransactionLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    return Transaction.of({
      run: (effect) =>
        database.drizzle
          .transaction(() => effect)
          .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die)),
    });
  })
);

export class Database extends Context.Service<
  Database,
  { drizzle: DrizzleDb }
>()("@recount/db/Database") {
  static readonly layerFromDrizzle = <E, R>(
    makeDrizzle: Effect.Effect<DrizzleDb, E, R>
  ) =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const drizzle = yield* makeDrizzle;

        return Database.of({ drizzle });
      })
    );

  static readonly layer = (options: DatabaseOptions) =>
    Database.layerFromDrizzle(
      PgDrizzle.make().pipe(Effect.provide(PgDrizzle.DefaultServices))
    ).pipe(Layer.provide(PgClient.layer({ url: options.connectionString })));
}
