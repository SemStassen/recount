import {
  applyMigrations,
  makePgMigrationExecutor,
  MigrationError,
  quoteIdentifier,
} from "@alchemy.run/sql/Migrations";
import { Database, transactionPgLayer } from "@recount/db";
import { migrations } from "@recount/deployment/planetscale-database";
import { PreviewDatabase } from "@recount/deployment/preview-database";
import { isPreviewDatabaseName } from "@recount/deployment/stage";
import * as Provider from "alchemy/Provider";
import { Effect, FileSystem, Layer, Path, Redacted } from "effect";
import { Client } from "pg";

import { seedPreviewDatabase } from "./seed.ts";

const toMigrationError = (cause: unknown) =>
  new MigrationError({ message: String(cause), cause });

const withClient = <A, E>(
  connectionUrl: string,
  use: (client: Client) => Effect.Effect<A, E>
) =>
  Effect.acquireUseRelease(
    Effect.tryPromise({
      try: async () => {
        const url = new URL(connectionUrl);
        url.searchParams.delete("sslmode");

        const client = new Client({
          connectionString: url.toString(),
          ssl: { rejectUnauthorized: true },
        });

        await client.connect();

        return client;
      },
      catch: toMigrationError,
    }),
    use,
    (client) =>
      Effect.promise(async () => {
        await client.end();
      })
  );

const databaseUrl = (adminConnectionUrl: string, database: string) => {
  const url = new URL(adminConnectionUrl);
  url.pathname = `/${database}`;

  return url.toString();
};

const query = (client: Client, sql: string, values?: Array<unknown>) =>
  Effect.tryPromise({
    try: async () => await client.query(sql, values),
    catch: toMigrationError,
  });

const dropDatabase = (adminConnectionUrl: string, name: string) =>
  withClient(adminConnectionUrl, (client) =>
    query(
      client,
      `DROP DATABASE IF EXISTS ${quoteIdentifier(name, "postgres")} WITH (FORCE)`
    )
  ).pipe(Effect.asVoid);

export const previewDatabaseProviderLayer = Provider.effect(
  PreviewDatabase,
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    return {
      // Reconcile on every deploy so new migrations reach the preview.
      diff: () => Effect.succeed({ action: "update" as const }),
      reconcile: Effect.fn("previewDatabaseProviderLayer.reconcile")(
        function* ({ news }) {
          // The admin role can access production data. Create, migrate and
          // seed only the preview's own database.
          if (!isPreviewDatabaseName(news.name)) {
            return yield* Effect.die(
              new Error(`Refusing non-preview database "${news.name}"`)
            );
          }

          const adminUrl = Redacted.value(news.adminConnectionUrl);
          const previewUrl = databaseUrl(adminUrl, news.name);

          const isNew = yield* withClient(adminUrl, (client) =>
            Effect.gen(function* () {
              const existing = yield* query(
                client,
                "SELECT 1 FROM pg_database WHERE datname = $1",
                [news.name]
              );

              if (existing.rowCount !== 0) {
                return false;
              }

              yield* query(
                client,
                `CREATE DATABASE ${quoteIdentifier(news.name, "postgres")}`
              );

              return true;
            })
          );

          const migrateAndSeed = Effect.gen(function* () {
            yield* withClient(previewUrl, (client) =>
              applyMigrations({
                resolved: migrations,
                executor: makePgMigrationExecutor(client),
              }).pipe(
                Effect.provideService(FileSystem.FileSystem, fileSystem),
                Effect.provideService(Path.Path, path)
              )
            );

            if (isNew) {
              yield* seedPreviewDatabase().pipe(
                Effect.provide(
                  transactionPgLayer.pipe(
                    Layer.provideMerge(
                      Database.layer({
                        connectionString: Redacted.make(previewUrl),
                      })
                    )
                  )
                ),
                Effect.orDie
              );
            }
          });

          // Only the deploy that creates the database seeds it. If a new
          // database fails to migrate or seed, drop it. The next deploy then
          // creates it again.
          yield* isNew
            ? migrateAndSeed.pipe(
                Effect.onError(() =>
                  dropDatabase(adminUrl, news.name).pipe(Effect.orDie)
                )
              )
            : migrateAndSeed;

          return { name: news.name };
        }
      ),
      delete: ({ olds }) =>
        dropDatabase(Redacted.value(olds.adminConnectionUrl), olds.name),
      read: ({ output }) => Effect.succeed(output),
      list: () => Effect.succeed([]),
    };
  })
);
