import { Context, Layer, Effect, Redacted, Schema } from "effect";
import { Pool } from "pg";

import { DatabaseOptions } from "./database.ts";

/** A raw node-postgres pool, for integrations such as Better Auth that need a `pg.Pool`. */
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
