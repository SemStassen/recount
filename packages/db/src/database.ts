import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import type { PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect";
import { Context, Effect, Layer, Schema } from "effect";
import type { SqlClient } from "effect/sql";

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
 * query interface. Their concrete types differ only by their driver client and
 * raw query result metadata.
 */
type DrizzleDb = PgEffectDatabase<
  PgDrizzle.EffectPgQueryEffectHKT,
  PgQueryResultHKT
> & {
  $client: SqlClient.SqlClient;
};

interface DatabaseShape {
  drizzle: DrizzleDb;
}

export class Database extends Context.Service<Database, DatabaseShape>()(
  "@recount/db/Database"
) {
  static readonly layerFromDrizzle = <E, R>(
    makeDrizzle: Effect.Effect<DrizzleDb, E, R>
  ) =>
    Layer.effect(
      Database,
      makeDrizzle.pipe(Effect.map((drizzle) => Database.of({ drizzle })))
    );

  static readonly layer = (options: DatabaseOptions) =>
    Database.layerFromDrizzle(PgDrizzle.makeWithDefaults()).pipe(
      Layer.provide(PgClient.layer({ url: options.connectionString }))
    );
}
