import * as NodeServices from "@effect/platform-node/NodeServices";
import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Effect, Exit, Path, Redacted, Schedule, Scope, Stream } from "effect";
import { ChildProcess } from "effect/process";
import { SqlClient } from "effect/sql";
import type { TestProject } from "vite-plus/test/node";

import { migrationsTable } from "../../src/migrations.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";

declare module "@effect/vitest" {
  interface ProvidedContext {
    postgresPort: number;
  }
}

const docker = Effect.fnUntraced(
  function* (args: ReadonlyArray<string>) {
    const child = yield* ChildProcess.make("docker", args, {
      stdin: "ignore",
      stderr: "inherit",
    });

    const output = yield* child.stdout.pipe(
      Stream.decodeText(),
      Stream.mkString
    );

    const exitCode = yield* child.exitCode;

    if (exitCode !== 0) {
      return yield* Effect.die(
        new Error(
          `docker ${args[0]} exited with status ${exitCode}. The PostgreSQL tests need a running Docker daemon.`
        )
      );
    }

    return output.trim();
  },
  Effect.scoped,
  Effect.orDie
);

const startPostgres = Effect.acquireRelease(
  docker([
    "run",
    "--detach",
    "--rm",
    "--env",
    `POSTGRES_USER=${postgresServer.user}`,
    "--env",
    `POSTGRES_PASSWORD=${Redacted.value(postgresServer.password)}`,
    "--env",
    `POSTGRES_DB=${postgresServer.templateDatabase}`,
    "--publish",
    "127.0.0.1::5432",
    "postgres:18",
  ]),
  (containerId) => docker(["rm", "--force", containerId])
);

const migrateTemplate = Effect.fnUntraced(function* (port: number) {
  const path = yield* Path.Path;

  // The server restarts once while the image initializes, so the first connections can fail.
  yield* Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`select 1`;
  }).pipe(
    Effect.provide(
      PgClient.layer({
        url: postgresUrl(port, postgresServer.templateDatabase),
      })
    ),
    Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 150 })
  );

  yield* PgDrizzle.make().pipe(
    Effect.provide(PgDrizzle.DefaultServices),
    Effect.flatMap((database) =>
      migrate(database, {
        migrationsFolder: path.join(import.meta.dirname, "../../migrations"),
        migrationsTable,
      })
    ),
    Effect.provide(
      PgClient.layer({
        url: postgresUrl(port, postgresServer.templateDatabase),
      })
    )
  );
});

/**
 * Vitest global setup. It starts a throwaway PostgreSQL 18 in Docker for each
 * run and migrates a template database once. Each test copies the template
 * into a database of its own. The container is removed at teardown.
 */
export default async function setup(project: TestProject) {
  const scope = Scope.makeUnsafe();

  const publishedPort = await Effect.runPromise(
    Effect.gen(function* () {
      const containerId = yield* startPostgres;

      const address = yield* docker(["port", containerId, "5432/tcp"]);

      const port = Number(address.slice(address.lastIndexOf(":") + 1));

      yield* migrateTemplate(port);

      return port;
    }).pipe(
      Scope.provide(scope),
      // Vitest runs no teardown after a failed setup, so remove the container here.
      Effect.onError(() => Scope.close(scope, Exit.void)),
      Effect.provide(NodeServices.layer)
    )
  );

  project.provide("postgresPort", publishedPort);

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  };
}
