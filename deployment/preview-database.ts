import * as Alchemy from "alchemy";
import * as Output from "alchemy/Output";
import * as Planetscale from "alchemy/Planetscale";
import * as Provider from "alchemy/Provider";
import { Resource } from "alchemy/Resource";
import {
  applyMigrations,
  makePgMigrationExecutor,
  MigrationError,
  quoteIdentifier,
} from "alchemy/SQL/Migrations/index";
import { Effect, FileSystem, Path, Redacted } from "effect";
import { Client } from "pg";

import { databaseId, migrations } from "./planetscale-database.ts";
import { productionStage } from "./stage.ts";

export interface PreviewDatabaseProps {
  /** Connection to the cluster's `postgres` database with CREATEDB. */
  readonly adminConnectionUrl: Redacted.Redacted;
  /** Logical database name, unique per preview stage. */
  readonly name: string;
}

/**
 * One logical database on the production cluster. Reconcile creates it
 * when missing and applies the application migrations; delete drops it.
 */
export type PreviewDatabase = Resource<
  "Recount.PreviewDatabase",
  PreviewDatabaseProps,
  { readonly name: string }
>;

export const PreviewDatabase = Resource<PreviewDatabase>(
  "Recount.PreviewDatabase"
);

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

export const PreviewDatabaseProvider = Provider.effect(
  PreviewDatabase,
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    return {
      // Reconcile on every deploy so new migrations reach the preview.
      diff: () => Effect.succeed({ action: "update" as const }),
      reconcile: ({ news }) =>
        Effect.gen(function* () {
          const adminUrl = Redacted.value(news.adminConnectionUrl);

          yield* withClient(adminUrl, (client) =>
            Effect.gen(function* () {
              const existing = yield* query(
                client,
                "SELECT 1 FROM pg_database WHERE datname = $1",
                [news.name]
              );

              if (existing.rowCount === 0) {
                yield* query(
                  client,
                  `CREATE DATABASE ${quoteIdentifier(news.name, "postgres")}`
                );
              }
            })
          );

          yield* withClient(databaseUrl(adminUrl, news.name), (client) =>
            applyMigrations({
              resolved: migrations,
              executor: makePgMigrationExecutor(client),
            }).pipe(
              Effect.provideService(FileSystem.FileSystem, fileSystem),
              Effect.provideService(Path.Path, path)
            )
          );

          return { name: news.name };
        }),
      delete: ({ olds }) =>
        withClient(Redacted.value(olds.adminConnectionUrl), (client) =>
          query(
            client,
            `DROP DATABASE IF EXISTS ${quoteIdentifier(olds.name, "postgres")} WITH (FORCE)`
          )
        ).pipe(Effect.asVoid),
      read: ({ output }) => Effect.succeed(output),
      list: () => Effect.succeed([]),
    };
  })
);

// Each preview gets its own empty logical database `pr_<n>` on the
// production node, so previews add no PlanetScale cost.
export const PreviewDatabaseOrigin = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;

  const database = yield* Planetscale.PostgresDatabase.ref(databaseId, {
    stage: productionStage,
  });

  const role = yield* Planetscale.PostgresRole("database-preview-role", {
    database,
    inheritedRoles: ["postgres"],
  });

  const previewDatabase = yield* PreviewDatabase("preview-database", {
    adminConnectionUrl: role.connectionUrl,
    name: stack.stage.replaceAll("-", "_"),
  });

  return Output.all(role.origin, previewDatabase.name).pipe(
    Output.map(([origin, name]) => ({ ...origin, database: name }))
  );
});
