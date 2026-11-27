import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect";
import { Context, Layer, Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";

const PostgresUrlString = Schema.String.check(
  Schema.makeFilter(
    (value) => {
      const url = URL.parse(value);

      return url?.protocol === "postgres:" || url?.protocol === "postgresql:";
    },
    { message: "Expected a PostgreSQL connection URL" }
  )
);

export const DatabaseOptions = Schema.Struct({
  connectionString: Schema.Redacted(PostgresUrlString),
});

export type DatabaseOptions = typeof DatabaseOptions.Encoded;

/**
 * Both native PostgreSQL and PGlite Drizzle adapters implement this PostgreSQL
 * query interface. Their concrete types differ only by their driver client.
 */
type DrizzleDb = PgEffectDatabase<
  PgDrizzle.EffectPgQueryEffectHKT,
  PgDrizzle.EffectPgQueryResultHKT
>;

interface DatabaseShape {
  drizzle: DrizzleDb;
  /** The client Drizzle runs on, so its transactions are this client's. */
  sqlClient: SqlClient.SqlClient;
}

export class Database extends Context.Service<Database, DatabaseShape>()(
  "@recount/db/Database"
) {
  static readonly layerFromDrizzle = <E, R>(
    makeDrizzle: Effect.Effect<DrizzleDb, E, R>
  ) =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const drizzle = yield* makeDrizzle;
        const sqlClient = yield* SqlClient.SqlClient;

        return Database.of({ drizzle, sqlClient });
      })
    );

  static readonly layer = (options: DatabaseOptions) =>
    Database.layerFromDrizzle(
      PgDrizzle.make().pipe(Effect.provide(PgDrizzle.DefaultServices))
    ).pipe(Layer.provide(PgClient.layer({ url: options.connectionString })));
}
