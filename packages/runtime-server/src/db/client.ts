import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { Config, Context, Layer, Effect } from "effect";
import { types } from "pg";
import type { CustomTypesConfig } from "pg";

const PgClientLayer = PgClient.layerConfig({
  url: Config.redacted("DATABASE_URL"),
  types: Config.succeed({
    getTypeParser: (typeId, format) => {
      const dateTimeTypeIds = new Set([
        1184, 1114, 1082, 1186, 1231, 1115, 1185, 1187, 1182,
      ]);

      if (dateTimeTypeIds.has(typeId)) {
        return (val: unknown) => val;
      }

      /* oxlint-disable-next-line typescript/no-unsafe-return */
      return types.getTypeParser(typeId, format);
    },
  } satisfies CustomTypesConfig),
});

type DrizzleDb = PgDrizzle.EffectPgDatabase;

export class Database extends Context.Service<
  Database,
  {
    drizzle: DrizzleDb;
  }
>()("@recount/runtime-server/Database") {
  static readonly layer = Layer.effect(
    Database,
    Effect.gen(function* () {
      const db = yield* PgDrizzle.make().pipe(
        Effect.provide(PgDrizzle.DefaultServices)
      );

      return Database.of({
        drizzle: db,
      });
    })
  ).pipe(Layer.provide(PgClientLayer));
}
