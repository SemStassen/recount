import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect";
import { Context, Layer, Effect, Option, Schema } from "effect";
import type { SqlClient } from "effect/sql";

import { makeScopedSqlClient } from "./database-scope.ts";
import type { DatabaseScope } from "./database-scope.ts";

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
  /** Runs statements in this Database's scope, or in a `withDatabaseScope` scope around them. */
  readonly drizzle: DrizzleDb;
  /** Drizzle bound to a scope. Request layers bind the trusted actor's scope. */
  readonly drizzleIn: (scope: DatabaseScope) => Effect.Effect<DrizzleDb>;
}

export class Database extends Context.Service<Database, DatabaseShape>()(
  "@recount/db/Database"
) {
  /** Builds Drizzle on a client whose statements run in a database scope. */
  static readonly layerFromClient = <I, Client extends SqlClient.SqlClient>(
    clientKey: Context.Key<I, Client>,
    makeDrizzle: Effect.Effect<DrizzleDb, never, I>
  ) =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const client = yield* clientKey;
        const scopedSqlClient = makeScopedSqlClient(client);

        const drizzleWith = (scope: Option.Option<DatabaseScope>) =>
          makeDrizzle.pipe(
            Effect.provideService(clientKey, scopedSqlClient(scope))
          );

        return Database.of({
          drizzle: yield* drizzleWith(Option.none()),
          drizzleIn: (scope) => drizzleWith(Option.some(scope)),
        });
      })
    );

  static readonly layer = (options: DatabaseOptions) =>
    Database.layerFromClient(
      PgClient.PgClient,
      PgDrizzle.make().pipe(Effect.provide(PgDrizzle.DefaultServices))
    ).pipe(Layer.provide(PgClient.layer({ url: options.connectionString })));

  /** Replaces `Database` with one bound to a scope that a request layer derives. */
  static readonly scopedLayer = <E, R>(
    makeScope: Effect.Effect<DatabaseScope, E, R>
  ) =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const database = yield* Database;
        const scope = yield* makeScope;

        return Database.of({
          drizzle: yield* database.drizzleIn(scope),
          drizzleIn: database.drizzleIn,
        });
      })
    );
}
